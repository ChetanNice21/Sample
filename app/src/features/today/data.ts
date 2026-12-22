import {
  applyOrderChange,
  dayOutcome,
  dayProfit,
  deliveryAmount,
  HOLIDAY_NOTE,
  isCreditLocked,
  isoWeekday,
  latestPlans,
  MAX_PACKS,
  OUT_OF_STOCK_NOTE,
  type Customer,
  type Delivery,
  type DeliveryExtra,
  type DeliveryLine,
  type DeliveryStatus,
  type Holiday,
  type ItemCost,
  type OneTimeOrder,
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

/** Customers' changes, one-time orders, pauses and the vendor's holidays for a day (owner reads all of them). */
async function loadChanges(bid: string, date: string) {
  const [changes, pauses, holidays, orders] = await Promise.all([
    getAll<OrderChange>(query(col(bid, "orderChanges"), where("date", "==", date))),
    // Pauses still running on or after the day (a bounded set), not every pause that ever started (grows forever).
    getAll<Pause>(query(col(bid, "pauses"), where("to", ">=", date))),
    getAll<Holiday>(query(col(bid, "holidays"), where("date", "==", date))),
    getAll<OneTimeOrder>(query(col(bid, "oneTimeOrders"), where("date", "==", date))),
  ]);
  const pausesOf = new Map<string, { from: string; to: string }[]>();
  for (const p of pauses) pausesOf.set(p.data.customerId, [...(pausesOf.get(p.data.customerId) ?? []), p.data]);
  const ordersOf = new Map<string, (OneTimeOrder & { id: string })[]>();
  for (const o of orders) ordersOf.set(o.data.customerId, [...(ordersOf.get(o.data.customerId) ?? []), { ...o.data, id: o.id }]);
  return {
    change: new Map(changes.map((c) => [c.data.customerId, c.data])),
    pausesOf,
    holidays: holidays.map((h) => h.data),
    ordersOf,
  };
}

async function expectedSheet(base: OwnerBase, date: string): Promise<Expected[]> {
  const bid = base.bid;
  const days = base.delivery?.days ?? [1, 2, 3, 4, 5, 6, 7];
  if (!days.includes(isoWeekday(date))) return [];
  const [customers, plans, { change, pausesOf, holidays, ordersOf }] = await Promise.all([
    getAll<Customer>(query(col(bid, "customers"))),
    getAll<Plan>(query(col(bid, "plans"))),
    loadChanges(bid, date),
  ]);
  const latest = latestPlans(plans.map((p) => p.data), date);
  const out: Expected[] = [];
  for (const { id: cid, data: c } of customers) {
    if (c.status === "removed" || !c.areaId) continue;
    const plan = latest.get(cid);
    const area = base.areas.find((a) => a.id === c.areaId);
    if (!area) continue;
    const lines: DeliveryLine[] = [];
    for (const l of plan?.items ?? []) {
      const item = base.items.find((i) => i.id === l.itemId);
      const pack = item?.packSizes.find((p) => p.id === l.packSizeId);
      if (!item || !pack) continue;
      // A customer can write their own plan (C4), so packs are clamped here like in applyOrderChange.
      const packs = Math.min(MAX_PACKS, Math.max(0, l.qty));
      if (packs > 0) lines.push({ itemId: item.id, itemName: item.name, unit: item.unit, packSizeId: pack.id, packLabel: pack.label, packs, qty: Math.round(packs * pack.qty * 1000) / 1000, delivered: null });
    }
    // One-time orders become extras (billed only once delivered, at the rate of the day).
    const extras: DeliveryExtra[] = [];
    for (const o of ordersOf.get(cid) ?? []) {
      const item = base.items.find((i) => i.id === o.itemId);
      const pack = item?.packSizes.find((p) => p.id === o.packSizeId);
      const packs = Math.min(MAX_PACKS, Math.max(0, o.packs));
      if (item && pack && packs > 0) extras.push({ itemId: item.id, itemName: item.name, unit: item.unit, packSizeId: pack.id, packLabel: pack.label, packs, qty: Math.round(packs * pack.qty * 1000) / 1000, orderId: o.id });
    }
    let status: DeliveryStatus = "pending";
    let note: string | null = null;
    let rowLines: DeliveryLine[] = [];
    if (plan && lines.length) {
      const day = dayOutcome({
        day: date,
        businessDays: base.delivery?.days ?? [1, 2, 3, 4, 5, 6, 7],
        schedule: plan.schedule,
        pauses: pausesOf.get(cid) ?? [],
        holidays,
        skip: false,
        lines,
        notes: { holiday: HOLIDAY_NOTE, paused: CUSTOMER_PAUSED, skipped: CUSTOMER_SKIPPED },
      });
      if (day.status === "none") {
        if (!extras.length) continue;
      } else {
        const ch = change.get(cid);
        const applied = day.status === "skipped" ? { status: "skipped" as const, lines: day.lines } : applyOrderChange(day.lines, ch);
        status = applied.status;
        rowLines = applied.lines;
        note = day.status === "skipped" ? day.note : applied.status === "skipped" ? CUSTOMER_SKIPPED : null;
      }
    } else if (!extras.length) {
      continue;
    }
    if (!rowLines.length && !extras.length) continue;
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
        lines: rowLines,
        extras: status === "skipped" ? [] : extras,
        status,
        reason: null,
        note,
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
      // Extras that came from a one-time order are the sheet's own; any other extra is the owner's, so hands off.
      if (!cur || cur.markedBy || cur.extras?.some((x) => !x.orderId) || cur.lines.some((l) => l.delivered != null)) continue;
      const own = [CUSTOMER_SKIPPED, CUSTOMER_PAUSED, HOLIDAY_NOTE, OUT_OF_STOCK_NOTE];
      if (cur.status !== "pending" && !(cur.status === "skipped" && own.includes(cur.note ?? ""))) continue;
      const same = cur.status === e.data.status && cur.note === e.data.note && JSON.stringify(cur.lines) === JSON.stringify(e.data.lines) && JSON.stringify(cur.extras ?? []) === JSON.stringify(e.data.extras);
      if (!same) track(updateDoc(doc(db, "businesses", bid, "deliveries", e.id), { status: e.data.status, lines: e.data.lines, extras: e.data.extras, note: e.data.note, editedAt: Timestamp.now() }));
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

/**
 * Days the owner credited from a Not received complaint (`creditId`): their status, lines and extras are frozen, by the
 * rules too, so the day is never taken off the bill twice (LATER 36c). Filled from the live listeners (useDeliveries),
 * so every mark path below skips them without a read; an offline mark of such a day would be refused on sync anyway.
 */
const creditLocked = new Set<string>();
export function noteCreditLocks(rows: { id: string; creditId?: string | null }[]) {
  for (const r of rows) {
    if (isCreditLocked(r)) creditLocked.add(r.id);
    else creditLocked.delete(r.id);
  }
}
const LOCKED_MSG = "This day was credited from a Not received complaint, so it cannot be changed. Use Due or correction on the customer instead.";
function unlocked(ids: string[]): string[] {
  const ok = ids.filter((id) => !creditLocked.has(id));
  const n = ids.length - ok.length;
  if (n) toast.error(ok.length ? `${n} credited day${n === 1 ? " was left as it is" : "s were left as they are"}.` : LOCKED_MSG);
  return ok;
}

/**
 * Change history (Phase 3 Step 2): one small `deliveryLog` record per change, written in the same batch as the change.
 * The page that marks says who is acting (name and role); the row facts come from the live listeners' rows, so no read.
 * Only the owner reads the log; staff may write only their own marks (rules).
 */
let actor: { name: string; role: "owner" | "staff" } = { name: "", role: "owner" };
export function setMarkActor(name: string, role: "owner" | "staff") {
  actor = { name: name.trim().slice(0, 60) || (role === "owner" ? "Owner" : "Helper"), role };
}
const rowMeta = new Map<string, { date: string; customerName: string; spot: string; areaId: string }>();
export function noteRowMeta(rows: { id: string; date: string; customerName: string; spot: string; areaId: string }[]) {
  for (const r of rows) rowMeta.set(r.id, { date: r.date, customerName: r.customerName, spot: r.spot, areaId: r.areaId });
}
const logRef = (bid: string) => doc(collection(db, "businesses", bid, "deliveryLog"));
const clip = (v: string | null | undefined, n: number) => (v == null ? null : v.slice(0, n));

function markLog(bid: string, id: string, uid: string, m: Mark) {
  const meta = rowMeta.get(id);
  if (!meta) return null; // unknown row: the mark itself still goes through, just without a history record
  return {
    ref: logRef(bid),
    data: {
      businessId: bid, date: meta.date, kind: "mark", by: uid, byName: actor.name, role: actor.role, at: Timestamp.now(),
      deliveryId: id, customerName: meta.customerName.slice(0, 80), spot: meta.spot.slice(0, 40), areaId: meta.areaId,
      status: m.status as "pending" | "delivered" | "notDelivered", reason: m.reason ?? null, note: clip(m.note, 300),
    },
  };
}

export function markDelivery(bid: string, id: string, uid: string, m: Mark) {
  if (!unlocked([id]).length) return;
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "deliveries", id), markFields(uid, m));
  const log = markLog(bid, id, uid, m);
  if (log) batch.set(log.ref, log.data);
  trackMark(batch.commit());
}

export function markMany(bid: string, all: string[], uid: string, m: Mark) {
  const ids = unlocked(all);
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => batch.update(doc(db, "businesses", bid, "deliveries", id), markFields(uid, m)));
    // One history record per batch ("40 marked delivered"), not one per delivery: keeps writes low.
    const first = rowMeta.get(ids[i]!);
    if (ids.length === 1) {
      const log = markLog(bid, ids[0]!, uid, m);
      if (log) batch.set(log.ref, log.data);
    } else if (first) {
      batch.set(logRef(bid), {
        businessId: bid, date: first.date, kind: "bulk", by: uid, byName: actor.name, role: actor.role, at: Timestamp.now(),
        count: Math.min(400, ids.length - i), status: m.status, reason: m.reason ?? null, note: clip(m.note, 300),
      });
    }
    trackMark(batch.commit());
  }
}

/** Owner only: partial quantities and extra items change lines and extras (staff rules do not allow it). */
export function saveException(bid: string, id: string, uid: string, p: { lines: DeliveryLine[]; extras: DeliveryExtra[]; mark?: Mark }) {
  if (!unlocked([id]).length) return;
  const batch = writeBatch(db);
  batch.update(doc(db, "businesses", bid, "deliveries", id), { lines: p.lines, extras: p.extras, editedAt: Timestamp.now(), ...(p.mark ? markFields(uid, p.mark) : {}) });
  const meta = rowMeta.get(id);
  if (meta) {
    batch.set(logRef(bid), {
      businessId: bid, date: meta.date, kind: "edit", by: uid, byName: actor.name, role: actor.role, at: Timestamp.now(),
      deliveryId: id, customerName: meta.customerName.slice(0, 80), spot: meta.spot.slice(0, 40), areaId: meta.areaId,
      ...(p.mark ? { status: p.mark.status as "pending" | "delivered" | "notDelivered" } : {}),
    });
  }
  trackMark(batch.commit());
}

/** Derived snapshot for dashboards: overwritten from the day's rows, never incremented. Owner only. */
export function writeSummary(bid: string, date: string, rows: DeliveryRow[], rates: Rate[], costs: ItemCost[] = []) {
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
  // Profit inputs only when the owner entered costs: revenue and cost of the delivered quantities, from these same rows.
  const profit = costs.length ? dayProfit(rows, rates, costs) : null;
  const summary = {
    businessId: bid, date, counts, load, total: rows.length, delivered: [...delivered.values()], earnedPaise: Math.round(earned), unpriced,
    ...(profit ? { profit } : {}),
  };
  // Free plan: never rewrite an identical snapshot (each open of Today used to write one).
  const sig = `${date}|${JSON.stringify(summary)}`;
  if (lastDone(bid, "summary") === sig) return;
  track(setDoc(doc(db, "businesses", bid, "dailySummaries", date), { ...summary, updatedAt: Timestamp.now() }).then(() => markDone(bid, "summary", sig)));
}
