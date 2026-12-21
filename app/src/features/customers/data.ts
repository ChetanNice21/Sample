import { today, type Customer, type Plan, type PlanLine, type Schedule } from "@doordelee/shared";
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { track } from "@/features/setup/data";
import { auth, db } from "@/lib/firebase";

export type CustomerRow = Customer & { id: string };
export type DueDraft = { amountPaise: number; period: string; note: string };

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);
const me = () => {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error("Not signed in");
  return u;
};

export const PAGE = 50;

/** One page of customers by name. Pass the last snapshot to continue. */
export async function loadCustomers(bid: string, after?: QueryDocumentSnapshot) {
  const base = query(col(bid, "customers"), orderBy("name"), limit(PAGE));
  const snap = await getDocs(after ? query(base, startAfter(after)) : base);
  return {
    rows: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Customer) })).filter((c) => c.status !== "removed"),
    last: snap.docs.at(-1),
    more: snap.size === PAGE,
  };
}

/** Phase 1 balances: the sum of ledger entries per customer (opening dues now; bills and payments later). Capped. */
export async function loadBalances(bid: string): Promise<Record<string, number>> {
  const snap = await getDocs(query(col(bid, "ledger"), limit(2000)));
  const out: Record<string, number> = {};
  for (const d of snap.docs) out[d.get("customerId")] = (out[d.get("customerId")] ?? 0) + (d.get("amountPaise") as number);
  return out;
}

export type Where = { areaId: string | null; wingId: string | null; flat: string | null; houseNo: string | null };

/** Another active customer at the same society + wing + flat, or the same house or plot. */
export async function findAtSameAddress(bid: string, w: Where, ignoreId?: string): Promise<CustomerRow | null> {
  if (!w.areaId) return null;
  const q = w.houseNo
    ? query(col(bid, "customers"), where("areaId", "==", w.areaId), where("houseNo", "==", w.houseNo), limit(5))
    : w.flat
      ? query(col(bid, "customers"), where("areaId", "==", w.areaId), where("wingId", "==", w.wingId), where("flat", "==", w.flat), limit(5))
      : null;
  if (!q) return null;
  const snap = await getDocs(q);
  const hit = snap.docs.find((d) => d.id !== ignoreId && d.get("status") !== "removed");
  return hit ? { id: hit.id, ...(hit.data() as Customer) } : null;
}

export type CustomerInput = Pick<Customer, "name" | "phone" | "areaId" | "wingId" | "flat" | "houseNo" | "address">;

function planDoc(bid: string, customerId: string, tz: string, schedule: Schedule, items: PlanLine[], customerUid?: string | null): [string, Plan] {
  const from = today(tz);
  return [
    `${customerId}_${from}`,
    {
      businessId: bid,
      customerId,
      ...(customerUid ? { customerUid } : {}),
      effectiveFrom: from,
      schedule: schedule.kind === "alternate" ? { kind: "alternate", anchor: from } : { kind: schedule.kind },
      items,
    },
  ];
}

/** Opening dues become ledger entries with deterministic ids, so a retry never doubles them. */
function addDueEntries(batch: ReturnType<typeof writeBatch>, bid: string, customerId: string, dues: DueDraft[], startAt: number, customerUid?: string | null) {
  dues.forEach((d, i) =>
    batch.set(doc(db, "businesses", bid, "ledger", `open_${customerId}_${startAt + i}`), {
      businessId: bid,
      customerId,
      ...(customerUid ? { customerUid } : {}),
      type: "openingDue",
      amountPaise: d.amountPaise,
      period: d.period,
      note: d.note || null,
      createdBy: me(),
      createdAt: serverTimestamp(),
    }),
  );
}

export function createCustomer(bid: string, tz: string, c: CustomerInput, schedule: Schedule, items: PlanLine[], dues: DueDraft[]): string {
  const ref = doc(col(bid, "customers"));
  const batch = writeBatch(db);
  const customer: Customer & { createdAt: unknown } = { businessId: bid, ...c, status: "active", source: "manual", createdAt: serverTimestamp() };
  batch.set(ref, customer);
  if (items.length) {
    const [id, plan] = planDoc(bid, ref.id, tz, schedule, items);
    batch.set(doc(db, "businesses", bid, "plans", id), plan);
  }
  addDueEntries(batch, bid, ref.id, dues, 1);
  track(batch.commit());
  return ref.id;
}

export function updateCustomer(bid: string, id: string, c: CustomerInput) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "customers", id), { ...c });
  track(batch.commit());
}

/** A new plan doc from today; the same day overwrites. Earlier plans stay as history. */
export function changePlan(bid: string, tz: string, customerId: string, customerUid: string | null | undefined, schedule: Schedule, items: PlanLine[]) {
  const [id, plan] = planDoc(bid, customerId, tz, schedule, items, customerUid);
  const batch = writeBatch(db);
  batch.set(doc(db, "businesses", bid, "plans", id), plan);
  track(batch.commit());
}

export function addDue(bid: string, customerId: string, customerUid: string | null | undefined, d: DueDraft) {
  const batch = writeBatch(db);
  addDueEntries(batch, bid, customerId, [d], Date.now(), customerUid);
  track(batch.commit());
}

/** Removing hides the customer. Ledger entries are never deleted, so the record is kept. */
export function removeCustomer(bid: string, id: string) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "customers", id), { status: "removed" });
  track(batch.commit());
}

export async function loadPlan(bid: string, customerId: string): Promise<Plan | null> {
  const snap = await getDocs(query(col(bid, "plans"), where("customerId", "==", customerId)));
  const plans = snap.docs.map((d) => d.data() as Plan).sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  return plans[0] ?? null;
}

export async function loadDues(bid: string, customerId: string) {
  const snap = await getDocs(query(col(bid, "ledger"), where("customerId", "==", customerId)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as { type: string; amountPaise: number; period: string; note: string | null }) }));
}

/** Latest plan per customer, for the list. Capped like balances. */
export async function loadPlans(bid: string): Promise<Record<string, Plan>> {
  const snap = await getDocs(query(col(bid, "plans"), limit(2000)));
  const out: Record<string, Plan> = {};
  for (const d of snap.docs) {
    const p = d.data() as Plan;
    if (!out[p.customerId] || p.effectiveFrom >= out[p.customerId]!.effectiveFrom) out[p.customerId] = p;
  }
  return out;
}
