import i18n from "i18next";
import {
  randomJoinCode,
  type JoinArea,
  type JoinCodeDoc,
  type JoinKind,
  type JoinRequest,
  type StaffInvite,
} from "@doordelee/shared";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { readCache } from "./cache";
import { auth, db } from "./firebase";

// Joining in Phase 1 runs on Firestore only (no Cloud Functions):
//   1. the user looks up joinCodes/{code} (get by exact code),
//   2. writes businesses/{bid}/joinRequests/{uid},
//   3. the owner approves in one batch (customer + link, or staff member doc).
// The rules in firestore.rules enforce each step.

const STAFF_CODE_DAYS = 7;

function uid(): string {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error(i18n.t("shared:auth.notSignedIn"));
  return u;
}

export type JoinCodeInfo = JoinCodeDoc & { code: string };

/** Returns the code if it exists, is active and has not expired; otherwise null. */
export async function lookupJoinCode(code: string): Promise<JoinCodeInfo | null> {
  const snap = await getDoc(doc(db, "joinCodes", code));
  if (!snap.exists()) return null;
  const d = snap.data() as JoinCodeDoc;
  const exp = d.expiresAt as Timestamp | null;
  if (!d.active || (exp && exp.toMillis() < Date.now())) return null;
  return { ...d, code };
}

export type JoinForm = {
  name: string;
  areaId?: string;
  wingId?: string;
  flat?: string;
  houseNo?: string;
};

/** Sends (or re-sends after a rejection) the signed-in user's request to join. */
export async function requestToJoin(info: JoinCodeInfo, form: JoinForm): Promise<void> {
  const me = uid();
  const ref = doc(db, "businesses", info.businessId, "joinRequests", me);
  const area = info.areas.find((a) => a.id === form.areaId);
  const req: JoinRequest = {
    businessId: info.businessId,
    uid: me,
    code: info.code,
    kind: info.kind,
    customerId: info.customerId ?? null,
    name: form.name.trim(),
    areaId: info.kind === "customer" && !info.customerId ? (form.areaId ?? null) : null,
    wingId: area?.wings.length ? (form.wingId ?? null) : null,
    flat: area?.kind === "society" ? (form.flat?.trim() ?? null) : null,
    houseNo: area?.kind === "houses" ? (form.houseNo?.trim() ?? null) : null,
    status: "pending",
    createdAt: serverTimestamp(),
  };
  const existing = await getDoc(ref).catch(() => null);
  if (existing?.exists()) {
    const status = (existing.data() as JoinRequest).status;
    if (status === "pending" || status === "approved") return;
    // Rejected before: withdraw and ask again.
    await deleteDoc(ref);
  }
  await setDoc(ref, req);
}

// ---------- Owner side ----------

/**
 * Creates a join code. A business-wide code (no customerId) replaces the previous one of the same
 * kind, tracked on the business doc as joinCodes.{kind}.
 */
export async function createJoinCode(opts: {
  businessId: string;
  businessName: string;
  kind: JoinKind;
  areas: JoinArea[];
  customerId?: string;
  /** A personal staff invite: single use, never replaces the business-wide code. */
  inviteId?: string;
  helperName?: string;
}): Promise<string> {
  const me = uid();
  const bizRef = doc(db, "businesses", opts.businessId);
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomJoinCode();
    try {
      await runTransaction(db, async (tx) => {
        const codeRef = doc(db, "joinCodes", code);
        if ((await tx.get(codeRef)).exists()) throw new Error("collision");
        const biz = await tx.get(bizRef);
        const personal = !!opts.inviteId;
        const previous = opts.customerId || personal ? null : (biz.get(`joinCodes.${opts.kind}`) as string | undefined);
        if (previous) tx.update(doc(db, "joinCodes", previous), { active: false });
        const data: JoinCodeDoc = {
          businessId: opts.businessId,
          businessName: opts.businessName,
          kind: opts.kind,
          customerId: opts.customerId ?? null,
          active: true,
          expiresAt: opts.kind === "staff" ? Timestamp.fromMillis(Date.now() + STAFF_CODE_DAYS * 86_400_000) : null,
          createdBy: me,
          areas: opts.kind === "customer" && !opts.customerId ? opts.areas : [],
          ...(personal ? { inviteId: opts.inviteId, helperName: (opts.helperName ?? "").slice(0, 60) } : {}),
        };
        tx.set(codeRef, data);
        if (!opts.customerId && !personal) tx.update(bizRef, { [`joinCodes.${opts.kind}`]: code });
      });
      return code;
    } catch (e) {
      if (!(e instanceof Error && e.message === "collision")) throw e;
    }
  }
  throw new Error(i18n.t("shared:auth.codeFailed"));
}

/** Keeps the areas snapshot on the active customer code in step with the business's areas. */
export async function refreshJoinCodeAreas(businessId: string, areas: JoinArea[]) {
  const biz = await getDoc(doc(db, "businesses", businessId));
  const code = biz.get("joinCodes.customer") as string | undefined;
  if (code) await updateDoc(doc(db, "joinCodes", code), { areas });
}

/** Approves a pending request in one batch, then stamps customerUid on the customer's history. */
export async function approveJoinRequest(
  req: JoinRequest,
  businessName: string,
  /** Staff: `inviteCode` is the helper's own single-use code (closed here, in the same batch); `remainingInvites` replaces the business's invite list. */
  opts: { areaIds?: string[]; inviteCode?: string; remainingInvites?: StaffInvite[] } = {},
): Promise<void> {
  const me = uid();
  const bid = req.businessId;
  const reqRef = doc(db, "businesses", bid, "joinRequests", req.uid);
  const batch = writeBatch(db);
  const decided = { status: "approved", decidedAt: serverTimestamp(), decidedBy: me };

  if (req.kind === "staff") {
    if (opts.inviteCode) {
      // Single use: a closed or revoked invite cannot be approved (the owner declines instead).
      const code = await getDoc(doc(db, "joinCodes", opts.inviteCode));
      if (!code.exists() || code.get("active") !== true) throw new Error("invite-closed");
      batch.update(doc(db, "joinCodes", opts.inviteCode), { active: false });
    }
    if (opts.remainingInvites) batch.update(doc(db, "businesses", bid), { staffInvites: opts.remainingInvites });
    // Helpers cannot read the business doc; the public profile tells them which uid is the owner ("by the owner").
    batch.set(doc(db, "businesses", bid, "public", "profile"), { ownerUid: me }, { merge: true });
    batch.update(reqRef, { ...decided, customerId: null });
    batch.set(doc(db, "businesses", bid, "members", req.uid), {
      businessId: bid,
      businessName,
      uid: req.uid,
      role: "staff",
      status: "active",
      areaIds: opts.areaIds ?? [],
      name: req.name,
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    readCache.drop(`members:${bid}`);
    return;
  }

  const existing = req.customerId;
  const customerRef = existing
    ? doc(db, "businesses", bid, "customers", existing)
    : doc(collection(db, "businesses", bid, "customers"));
  if (existing) {
    batch.update(customerRef, { linkedUid: req.uid });
  } else {
    batch.set(customerRef, {
      businessId: bid,
      name: req.name,
      phone: null,
      areaId: req.areaId,
      wingId: req.wingId,
      flat: req.flat,
      houseNo: req.houseNo,
      status: "active",
      address: null,
      source: "joinRequest",
      linkedUid: req.uid,
      createdAt: serverTimestamp(),
    });
  }
  batch.update(reqRef, { ...decided, customerId: customerRef.id });
  batch.set(doc(db, "users", req.uid, "links", bid), {
    businessId: bid,
    customerId: customerRef.id,
    businessName,
    linkedAt: serverTimestamp(),
  });
  await batch.commit();
  if (existing) await stampCustomerUid(bid, existing, req.uid);
}

export async function rejectJoinRequest(req: JoinRequest): Promise<void> {
  await updateDoc(doc(db, "businesses", req.businessId, "joinRequests", req.uid), {
    status: "rejected",
    decidedAt: serverTimestamp(),
    decidedBy: uid(),
  });
}

/** Collections whose docs carry customerUid so the linked customer can read them. */
const CUSTOMER_COLLECTIONS = ["plans", "orderChanges", "pauses", "deliveries", "ledger", "bills"] as const;

/** Paginated, so a long history never loads at once. Ledger and bills allow only this one stamp. */
async function stampCustomerUid(bid: string, customerId: string, customerUid: string) {
  for (const coll of CUSTOMER_COLLECTIONS) {
    let last: QueryDocumentSnapshot | undefined;
    for (;;) {
      const base = query(collection(db, "businesses", bid, coll), where("customerId", "==", customerId), limit(200));
      const page = await getDocs(last ? query(base, startAfter(last)) : base);
      const batch = writeBatch(db);
      let n = 0;
      for (const d of page.docs) {
        if (d.get("customerUid") == null) {
          batch.update(d.ref, { customerUid });
          n++;
        }
      }
      if (n) await batch.commit();
      if (page.size < 200) break;
      last = page.docs[page.docs.length - 1];
    }
  }
}
