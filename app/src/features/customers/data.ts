import { chunks, latestPlans, sumByCustomer, today, type Customer, type Plan, type PlanLine, type Schedule } from "@doordelee/shared";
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
import { MINUTE, readCache } from "@/lib/cache";
import { forget } from "@/lib/once";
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

export type PageExtras = { balances: Record<string, number>; plans: Record<string, Plan> };

/**
 * Dues and the current plan for the customers on screen only: ledger and plan docs queried with
 * `customerId in [30 ids]`, so reads grow with the page, not with the whole vendor (was up to 2,000 + 2,000).
 * TODO(Phase 2 Step 2): replace the ledger part with the stored dues total on each customer doc (0 extra reads).
 */
export async function loadPageExtras(bid: string, ids: string[]): Promise<PageExtras> {
  const groups = chunks(ids);
  const [ledger, plans] = await Promise.all([
    Promise.all(groups.map((g) => getDocs(query(col(bid, "ledger"), where("customerId", "in", g))))),
    Promise.all(groups.map((g) => getDocs(query(col(bid, "plans"), where("customerId", "in", g))))),
  ]);
  const balances = sumByCustomer(ledger.flatMap((s) => s.docs.map((d) => ({ customerId: d.get("customerId") as string, amountPaise: d.get("amountPaise") as number }))));
  const latest = latestPlans(plans.flatMap((s) => s.docs.map((d) => d.data() as Plan)));
  return { balances, plans: Object.fromEntries(latest) };
}

export type FirstPage = Awaited<ReturnType<typeof loadCustomers>> & PageExtras;

/**
 * The first page of customers with their dues and plans, cached for 2 minutes so moving between Customers and
 * Billing does not read it again. Every write in this file drops the cache; `fresh` skips it (retry, after approvals).
 */
export function loadFirstPage(bid: string, fresh = false): Promise<FirstPage> {
  if (fresh) dropCustomerCache(bid);
  return readCache.get(`customers:${bid}`, 2 * MINUTE, async () => {
    const page = await loadCustomers(bid);
    return { ...page, ...(await loadPageExtras(bid, page.rows.map((r) => r.id))) };
  });
}

/**
 * After any customer or plan write: drop the cached first page, and let Today rebuild tomorrow's sheet on its next
 * open (the once-a-day build would otherwise miss a customer added or a plan changed after it ran).
 */
export function dropCustomerCache(bid: string) {
  readCache.drop(`customers:${bid}`);
  forget(bid, "tomorrowBuilt", "reconciled");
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
  dropCustomerCache(bid);
  if (dues.length) readCache.drop(`ledgerTotals:${bid}`);
  return ref.id;
}

export function updateCustomer(bid: string, id: string, c: CustomerInput) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "customers", id), { ...c });
  track(batch.commit());
  dropCustomerCache(bid);
}

/** A new plan doc from today; the same day overwrites. Earlier plans stay as history. */
export function changePlan(bid: string, tz: string, customerId: string, customerUid: string | null | undefined, schedule: Schedule, items: PlanLine[]) {
  const [id, plan] = planDoc(bid, customerId, tz, schedule, items, customerUid);
  const batch = writeBatch(db);
  batch.set(doc(db, "businesses", bid, "plans", id), plan);
  track(batch.commit());
  dropCustomerCache(bid);
}

export function addDue(bid: string, customerId: string, customerUid: string | null | undefined, d: DueDraft) {
  const batch = writeBatch(db);
  addDueEntries(batch, bid, customerId, [d], Date.now(), customerUid);
  track(batch.commit());
  dropCustomerCache(bid);
  readCache.drop(`ledgerTotals:${bid}`);
}

/** Removing hides the customer. Ledger entries are never deleted, so the record is kept. */
export function removeCustomer(bid: string, id: string) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "customers", id), { status: "removed" });
  track(batch.commit());
  dropCustomerCache(bid);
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
