import {
  applyOrderChange,
  deliveryAmount,
  isScheduledOn,
  isoWeekday,
  latestPlans,
  type Customer,
  type Delivery,
  type DeliveryExtra,
  type DeliveryLine,
  type DeliveryStatus,
  type OrderChange,
  type Pause,
  type Plan,
  type Rate,
} from "@doordelee/shared";
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  setDoc,
  updateDoc,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { toast } from "sonner";
import { track } from "@/features/setup/data";
import type { OwnerBase } from "@/features/owner/owner-context";
import { db } from "@/lib/firebase";
import { lastDone, markDone } from "@/lib/once";

export type DeliveryRow = Delivery & { id: string; pendingSync: boolean };

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);
export const deliveryId = (date: string, customerId: string) => `${date}_${customerId}`;

/** Reads every doc of a query in pages of 500 (capped), so big vendors never load in one request. */
async function getAll<T>(q: ReturnType<typeof query>, cap = 5000): Promise<{ id: string; data: T }[]> {
  const out: { id: string; data: T }[] = [];
  let last: QueryDocumentSnapshot<unknown> | undefined;
  while (out.length < cap) {
    const page = await getDocs(last ? query(q, startAfter(last), limit(500)) : query(q, limit(500)));
    page.docs.forEach((d) => out.push({ id: d.id, data: d.data() as T }));
    if (page.size < 500) break;
    last = page.docs.at(-1) as QueryDocumentSnapshot<unknown> | undefined;
  }
  return out;
}

/** What one delivery doc should hold for a day, with the customer's change or pause applied. */
type Expected = { id: string; data: Delivery };

/** Customers' changes and pauses for a day (owner reads all of them). */
async function loadChanges(bid: string, date: string) {
  const [changes, pauses] = await Promise.all([
    getAll<OrderChange>(query(col(bid, "orderChanges"), where("date", "==", date))),
    // Pauses still running on or after the day (a bounded set), not every pause that ever started (grows forever).
    getAll<Pause>(query(col(bid, "pauses"), where("to", ">=", date))),
  ]);
  return {
    change: new Map(changes.map((c) => [c.data.customerId, c.data])),
    paused: new Set(pauses.filter((p) => p.data.from <= date).map((p) => p.data.customerId)),
  };
}

async function expectedSheet(base: OwnerBase, date: string): Promise<Expected[]> {
  const bid = base.bid;
  const days = base.delivery?.days ?? [1, 2, 3, 4, 5, 6, 7];
  if (!days.includes(isoWeekday(date))) return [];
  const [customers, plans, { change, paused }] = await Promise.all([
    getAll<Customer>(query(col(bid, "customers"))),
    getAll<Plan>(query(col(bid, "plans"))),
    loadChanges(bid, date),
  ]);
  const latest = latestPlans(plans.map((p) => p.data), date);
  const out: Expected[] = [];
  for (const { id: cid, data: c } of customers) {
    const plan = latest.get(cid);
    if (c.status === "removed" || !plan || !c.areaId || !isScheduledOn(plan.schedule, date)) continue;
    const area = base.areas.find((a) => a.id === c.areaId);
    if (!area) continue;
    const lines: DeliveryLine[] = [];
    for (const l of plan.items) {
      const item = base.items.find((i) => i.id === l.itemId);
      const pack = item?.packSizes.find((p) => p.id === l.packSizeId);
      if (!item || !pack) continue;
      lines.push({ itemId: item.id, itemName: item.name, unit: item.unit, packSizeId: pack.id, packLabel: pack.label, packs: l.qty, qty: Math.round(l.qty * pack.qty * 1000) / 1000, delivered: null });
    }
    if (!lines.length) continue;
    const ch = change.get(cid);
    const applied = paused.has(cid) ? { status: "skipped" as const, lines } : applyOrderChange(lines, ch);
    const wing = area.wings.find((w) => w.id === c.wingId)?.name;
    out.push({
      id: deliveryId(date, cid),
      data: {
        businessId: bid,
        date,
        customerId: cid,
        ...(c.linkedUid ? { customerUid: c.linkedUid } : {}),
        areaId: area.id,
        wingId: c.wingId ?? null,
        routeOrder: area.routeOrder,
        customerName: c.name,
        spot: c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? `House ${c.houseNo}` : "",
        lines: applied.lines,
        extras: [],
        status: applied.status,
        reason: null,
        note: applied.status === "skipped" ? (paused.has(cid) ? CUSTOMER_PAUSED : CUSTOMER_SKIPPED) : null,
        markedBy: null,
        markedAt: null,
      },
    });
  }
  return out;
}

export const CUSTOMER_SKIPPED = "Skipped by customer";
export const CUSTOMER_PAUSED = "Paused by customer";

/**
 * Builds the day sheet on the owner's device: one delivery doc per customer scheduled that day,
 * with deterministic ids and the customers' changes and pauses applied. Only missing docs are created, so
 * marks already made are never overwritten. With `reconcile` (once the customer cutoff has passed) unmarked
 * docs built earlier are also brought in line with the final changes.
 * Reads (free plan): every customer and plan version of the vendor, the day's changes and running pauses, and the
 * day's deliveries unless the caller already has them from its live listener (`existing`). Callers run it at most
 * once per day per device (see lib/once.ts), plus the owner's "Refresh sheet".
 */
export async function buildSheet(base: OwnerBase, date: string, opts: { reconcile?: boolean; existing?: (Delivery & { id: string })[] } = {}): Promise<number> {
  const bid = base.bid;
  const [existing, expected] = await Promise.all([
    opts.existing ? Promise.resolve(opts.existing.map((d) => ({ id: d.id, data: d as Delivery }))) : getAll<Delivery>(query(col(bid, "deliveries"), where("date", "==", date))),
    expectedSheet(base, date),
  ]);
  const have = new Map(existing.map((e) => [e.id, e.data]));
  const writes = expected.filter((e) => !have.has(e.id));

  if (opts.reconcile) {
    for (const e of expected) {
      const cur = have.get(e.id);
      // Untouched by anyone: not marked, no partial quantity, no extra item, and still the sheet's own skip or plan.
      if (!cur || cur.markedBy || cur.extras?.length || cur.lines.some((l) => l.delivered != null)) continue;
      if (cur.status !== "pending" && !(cur.status === "skipped" && (cur.note === CUSTOMER_SKIPPED || cur.note === CUSTOMER_PAUSED))) continue;
      const same = cur.status === e.data.status && cur.note === e.data.note && JSON.stringify(cur.lines) === JSON.stringify(e.data.lines);
      if (!same) track(updateDoc(doc(db, "businesses", bid, "deliveries", e.id), { status: e.data.status, lines: e.data.lines, note: e.data.note }));
    }
  }
  // One write per doc, not awaited (works offline). If another device (or an offline build syncing late)
  // already created the doc, rules reject the overwrite because builtAt differs; that is expected, so it is
  // ignored, and the server copy (with its marks) wins. Batches would reject 400 new docs for one clash.
  const builtAt = Timestamp.now();
  for (const w of writes) {
    setDoc(doc(db, "businesses", bid, "deliveries", w.id), { ...w.data, builtAt }).catch((e: { code?: string }) => {
      if (e?.code !== "permission-denied") track(Promise.reject(e));
    });
  }
  return writes.length;
}

type Mark = { status: DeliveryStatus; reason?: string | null; note?: string | null };

/** The fields staff may change (rules enforce the same list). markedAt is the device clock, so offline marks keep their real time. */
function markFields(uid: string, m: Mark) {
  return { status: m.status, reason: m.reason ?? null, note: m.note ?? null, markedBy: uid, markedAt: Timestamp.now() };
}

/** A mark rejected by the rules (someone else already marked it, or the day is over) is not a connection problem. */
function trackMark(p: Promise<unknown>) {
  p.catch((e: { code?: string }) => {
    if (e?.code === "permission-denied") toast.error("A mark was not saved: it was already marked by someone else, or that day is over.");
    else track(Promise.reject(e));
  });
}

export function markDelivery(bid: string, id: string, uid: string, m: Mark) {
  trackMark(updateDoc(doc(db, "businesses", bid, "deliveries", id), markFields(uid, m)));
}

export function markMany(bid: string, ids: string[], uid: string, m: Mark) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => batch.update(doc(db, "businesses", bid, "deliveries", id), markFields(uid, m)));
    trackMark(batch.commit());
  }
}

/** Owner only: partial quantities and extra items change lines and extras (staff rules do not allow it). */
export function saveException(bid: string, id: string, uid: string, p: { lines: DeliveryLine[]; extras: DeliveryExtra[]; mark?: Mark }) {
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "deliveries", id), { lines: p.lines, extras: p.extras, ...(p.mark ? markFields(uid, p.mark) : {}) });
  trackMark(batch.commit());
}

/** Derived snapshot for dashboards: overwritten from the day's rows, never incremented. Owner only. */
export function writeSummary(bid: string, date: string, rows: DeliveryRow[], rates: Rate[]) {
  const counts: Record<DeliveryStatus, number> = { pending: 0, delivered: 0, notDelivered: 0, skipped: 0 };
  const load: Record<string, number> = {};
  const delivered = new Map<string, { name: string; unit: string; qty: number }>();
  let earned = 0;
  let unpriced = 0;
  for (const r of rows) {
    counts[r.status]++;
    if (r.status === "delivered") {
      const a = deliveryAmount(r, rates);
      earned += a.paise;
      unpriced += a.unpriced;
      for (const l of r.lines) {
        const d = delivered.get(`${l.itemId}|${l.unit}`) ?? { name: l.itemName, unit: l.unit, qty: 0 };
        d.qty = Math.round((d.qty + (l.delivered ?? l.qty)) * 1000) / 1000;
        delivered.set(`${l.itemId}|${l.unit}`, d);
      }
      for (const e of r.extras ?? []) {
        const d = delivered.get(`${e.itemId}|${e.unit}`) ?? { name: e.itemName, unit: e.unit, qty: 0 };
        d.qty = Math.round((d.qty + e.qty) * 1000) / 1000;
        delivered.set(`${e.itemId}|${e.unit}`, d);
      }
    }
    if (r.status === "skipped") continue;
    for (const l of r.lines) load[`${l.itemName} (${l.unit})`] = Math.round(((load[`${l.itemName} (${l.unit})`] ?? 0) + l.qty) * 1000) / 1000;
  }
  const summary = { businessId: bid, date, counts, load, total: rows.length, delivered: [...delivered.values()], earnedPaise: Math.round(earned), unpriced };
  // Free plan: never rewrite an identical snapshot (each open of Today used to write one).
  const sig = `${date}|${JSON.stringify(summary)}`;
  if (lastDone(bid, "summary") === sig) return;
  track(setDoc(doc(db, "businesses", bid, "dailySummaries", date), { ...summary, updatedAt: Timestamp.now() }).then(() => markDone(bid, "summary", sig)));
}
