import { randomInt } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/https";
import { db } from "./admin.js";
import { linkCustomer } from "./link.js";
import { rateLimit } from "./rateLimit.js";

const CODE_RE = /^\d{6}$/;
const STAFF_CODE_DAYS = 7;

function requireUid(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  return req.auth.uid;
}

function str(v: unknown, max = 80): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= max ? t : null;
}

async function loadCode(code: unknown) {
  if (typeof code !== "string" || !CODE_RE.test(code)) throw new HttpsError("invalid-argument", "Enter the 6-digit code.");
  const snap = await db.doc(`joinCodes/${code}`).get();
  const expiresAt = snap.get("expiresAt") as Timestamp | null | undefined;
  if (!snap.exists || snap.get("active") !== true || (expiresAt && expiresAt.toMillis() < Date.now())) {
    throw new HttpsError("not-found", "This code is not valid. Ask your vendor for a new one.");
  }
  return {
    code,
    businessId: snap.get("businessId") as string,
    kind: snap.get("kind") as "customer" | "staff",
    customerId: (snap.get("customerId") as string | null) ?? null,
  };
}

/** Owner creates a join code. Business-wide codes replace the previous one of the same kind. */
export const createJoinCode = onCall(async (req) => {
  const uid = requireUid(req);
  const { businessId, kind, customerId } = req.data ?? {};
  if (typeof businessId !== "string" || (kind !== "customer" && kind !== "staff")) {
    throw new HttpsError("invalid-argument", "Bad request.");
  }
  const biz = await db.doc(`businesses/${businessId}`).get();
  if (biz.get("ownerUid") !== uid) throw new HttpsError("permission-denied", "Only the owner can invite.");
  await rateLimit(uid, "createJoinCode", 30, 60);

  if (!customerId) {
    const old = await db.collection("joinCodes").where("businessId", "==", businessId).where("kind", "==", kind)
      .where("customerId", "==", null).where("active", "==", true).get();
    const batch = db.batch();
    old.docs.forEach((d) => batch.update(d.ref, { active: false }));
    await batch.commit();
  }
  const expiresAt = kind === "staff" ? Timestamp.fromMillis(Date.now() + STAFF_CODE_DAYS * 86_400_000) : null;
  for (let i = 0; i < 10; i++) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    try {
      await db.doc(`joinCodes/${code}`).create({
        businessId, kind, customerId: typeof customerId === "string" ? customerId : null,
        active: true, expiresAt, createdBy: uid, createdAt: FieldValue.serverTimestamp(),
      });
      return { code, expiresAt: expiresAt?.toMillis() ?? null };
    } catch {
      // Collision with an existing code: try another.
    }
  }
  throw new HttpsError("unavailable", "Could not create a code. Try again.");
});

/** Shows who the code belongs to before joining (X1). Areas are returned for customer codes. */
// Works before sign-in (X1 shows the vendor first), so it is limited per uid or per IP.
export const checkJoinCode = onCall(async (req) => {
  const key = req.auth?.uid ?? `ip_${(req.rawRequest.ip ?? "unknown").replace(/[^\w.:-]/g, "_")}`;
  await rateLimit(key, "checkJoinCode", 20, 15);
  const c = await loadCode(req.data?.code);
  const profile = await db.doc(`businesses/${c.businessId}/public/profile`).get();
  let areas: { id: string; name: string; kind: string; wings: { id: string; name: string }[] }[] = [];
  if (c.kind === "customer" && !c.customerId) {
    const snap = await db.collection(`businesses/${c.businessId}/areas`).orderBy("routeOrder").limit(200).get();
    areas = snap.docs.map((d) => ({ id: d.id, name: d.get("name"), kind: d.get("kind"), wings: d.get("wings") ?? [] }));
  }
  return { businessName: profile.get("name") ?? "", kind: c.kind, personal: !!c.customerId, areas };
});

/** Joins a vendor as staff or customer. Idempotent for the same user. */
export const redeemJoinCode = onCall(async (req) => {
  const uid = requireUid(req);
  await rateLimit(uid, "joinCode", 10, 15);
  const c = await loadCode(req.data?.code);
  const bid = c.businessId;
  const name = str(req.data?.name) ?? (req.auth?.token.name as string | undefined) ?? null;

  if (c.kind === "staff") {
    const biz = await db.doc(`businesses/${bid}`).get();
    if (biz.get("ownerUid") === uid) throw new HttpsError("failed-precondition", "You own this business.");
    const ref = db.doc(`businesses/${bid}/members/${uid}`);
    await db.runTransaction(async (tx) => {
      const m = await tx.get(ref);
      const profile = await tx.get(db.doc(`businesses/${bid}/public/profile`));
      if (m.exists && m.get("status") === "active") return;
      tx.set(ref, {
        businessId: bid, businessName: profile.get("name") ?? "", uid, role: "staff", status: "active",
        areaIds: m.get("areaIds") ?? [], name, joinedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
    return { kind: "staff", businessId: bid };
  }

  const existing = await db.doc(`users/${uid}/links/${bid}`).get();
  if (existing.exists) return { kind: "customer", businessId: bid, customerId: existing.get("customerId") };

  let customerId = c.customerId;
  if (!customerId) {
    if (!name) throw new HttpsError("invalid-argument", "Enter your name.");
    const areaId = str(req.data?.areaId);
    const area = areaId ? await db.doc(`businesses/${bid}/areas/${areaId}`).get() : null;
    if (!area?.exists) throw new HttpsError("invalid-argument", "Choose your society or area.");
    const wings = (area.get("wings") ?? []) as { id: string }[];
    const wingId = str(req.data?.wingId);
    if (wings.length && !wings.some((w) => w.id === wingId)) throw new HttpsError("invalid-argument", "Choose your wing.");
    const ref = db.collection(`businesses/${bid}/customers`).doc();
    await ref.set({
      businessId: bid, name, phone: (req.auth?.token.phone_number as string | undefined) ?? null,
      areaId, wingId: wings.length ? wingId : null,
      flat: area.get("kind") === "society" ? str(req.data?.flat, 20) : null,
      houseNo: area.get("kind") === "houses" ? str(req.data?.houseNo, 40) : null,
      status: "new", source: "joinCode", linkedUid: null, createdAt: FieldValue.serverTimestamp(),
    });
    customerId = ref.id;
  }
  try {
    await linkCustomer(bid, customerId, uid);
  } catch {
    throw new HttpsError("failed-precondition", "This invite was already used by another account. Ask your vendor.");
  }
  return { kind: "customer", businessId: bid, customerId };
});
