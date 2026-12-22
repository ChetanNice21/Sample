import type { Member, StaffInvite } from "@doordelee/shared";
import { collection, doc, getDocs, limit, query, setDoc, Timestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { saveInvites } from "@/features/setup/data";
import { auth, db } from "@/lib/firebase";
import { createJoinCode } from "@/lib/join";
import { lastDone, markDone } from "@/lib/once";

/** A helper who has joined (members/{uid}, role staff). */
export type Helper = Member & { uid: string };

const me = () => {
  const u = auth.currentUser;
  if (!u) throw new Error("Not signed in");
  return u;
};

/** Active helpers: one read of the members collection (owner plus a handful of helpers), when the screen opens. */
export async function loadHelpers(bid: string): Promise<Helper[]> {
  const snap = await getDocs(query(collection(db, "businesses", bid, "members"), where("role", "==", "staff"), limit(100)));
  return snap.docs
    .map((d) => ({ ...(d.data() as Member), uid: d.id }))
    .filter((m) => m.status === "active")
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}

/** The helper's route: areas in the order they walk them. Rules let only the owner change it. */
export async function saveRoute(bid: string, helper: Helper, areaIds: string[]) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "members", helper.uid), { areaIds });
  await batch.commit();
}

export async function removeHelper(bid: string, uid: string) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "members", uid), { status: "removed" });
  await batch.commit();
}

/** The owner covers this helper's route for the IST day `date`: the helper's marks stop (rules), the owner marks instead. */
export async function takeOverRoute(bid: string, helper: Helper, date: string, giveBack = false) {
  const u = me();
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "members", helper.uid), { takeoverDate: giveBack ? null : date });
  batch.set(doc(collection(db, "businesses", bid, "deliveryLog")), {
    businessId: bid,
    date,
    kind: giveBack ? "giveback" : "takeover",
    by: u.uid,
    byName: (u.displayName ?? "Owner").slice(0, 60),
    role: "owner",
    at: Timestamp.now(),
    helperName: (helper.name ?? "Helper").slice(0, 60),
  });
  await batch.commit();
}

/** Closes a join code (rules: the owner may change `active`). */
const revokeCode = (code: string) => updateDoc(doc(db, "joinCodes", code), { active: false });

/** Makes the helper's own single-use link (7 days) and saves the invite on the business. Needs a connection. */
export async function inviteHelper(opts: { bid: string; businessName: string; invites: StaffInvite[]; name: string; phone: string; areaIds?: string[] }) {
  const id = crypto.randomUUID().slice(0, 8);
  const code = await createJoinCode({ businessId: opts.bid, businessName: opts.businessName, kind: "staff", areas: [], inviteId: id, helperName: opts.name });
  const invite: StaffInvite = { id, name: opts.name.trim(), phone: opts.phone, areaIds: opts.areaIds ?? [], invitedAt: Date.now(), code };
  const invites = [...opts.invites, invite];
  saveInvites(opts.bid, invites);
  return { invite, invites };
}

/** A fresh link for an invite whose link ran out (or was revoked): the old code is closed first. */
export async function renewInvite(opts: { bid: string; businessName: string; invites: StaffInvite[]; invite: StaffInvite }) {
  if (opts.invite.code) await revokeCode(opts.invite.code).catch(() => undefined);
  const code = await createJoinCode({ businessId: opts.bid, businessName: opts.businessName, kind: "staff", areas: [], inviteId: opts.invite.id, helperName: opts.invite.name });
  const invites = opts.invites.map((i) => (i.id === opts.invite.id ? { ...i, code, invitedAt: Date.now() } : i));
  saveInvites(opts.bid, invites);
  return { code, invites };
}

/** Revoke: the link stops working at once and the invite goes away. */
export async function revokeInvite(opts: { bid: string; invites: StaffInvite[]; invite: StaffInvite }) {
  if (opts.invite.code) await revokeCode(opts.invite.code);
  const invites = opts.invites.filter((i) => i.id !== opts.invite.id);
  saveInvites(opts.bid, invites);
  return invites;
}

/** Once a session: writes the owner's uid on the public profile so helpers can tell "the owner" from a colleague. */
export function ensureOwnerUid(bid: string) {
  if (lastDone(bid, "ownerUid")) return;
  const u = me();
  void setDoc(doc(db, "businesses", bid, "public", "profile"), { ownerUid: u.uid }, { merge: true }).then(() => markDone(bid, "ownerUid", "1"));
}
