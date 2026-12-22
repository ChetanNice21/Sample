import { roundToRupee, type Paise } from "./money";
import type { Delivery } from "./model";
import { DEFAULT_CUTOFF, MAX_PAUSE_DAYS, isOpenForChanges, pauseLength, type CutoffSettings, type Pause } from "./orders";
import { deliveryAmount, type RateLike } from "./rates";

/**
 * A customer with several vendors (Phase 3 Step 1). Every vendor stays separate: one link, one customer id, one
 * colour, one pause per vendor. The "All vendors" summary is today's status and each vendor's month so far,
 * side by side. Nothing here ever adds two vendors' money together.
 */

const millis = (t: unknown): number => {
  if (t && typeof (t as { toMillis?: unknown }).toMillis === "function") return (t as { toMillis: () => number }).toMillis();
  if (t instanceof Date) return t.getTime();
  return Number.POSITIVE_INFINITY; // a link still waiting for its server time is the newest
};

/**
 * Links in the order they were made (oldest first, then by business id), so a vendor keeps its colour and place in
 * the switcher when the customer joins another one. Firestore returns links by document id, which would reshuffle them.
 * Duplicate business ids (should never happen) keep only the first.
 */
export function orderLinks<T extends { businessId: string; linkedAt?: unknown }>(links: T[]): T[] {
  const seen = new Set<string>();
  return [...links]
    .sort((a, b) => millis(a.linkedAt) - millis(b.linkedAt) || a.businessId.localeCompare(b.businessId))
    .filter((l) => (seen.has(l.businessId) ? false : (seen.add(l.businessId), true)));
}

// ---------- Pause all vendors ----------

/** Pause ids are deterministic, so a retried "Pause all" never makes the same pause twice at a vendor. */
export const pauseId = (customerId: string, from: string, to: string) => `${customerId}_${from}_${to}`;

export type PauseTarget = {
  bid: string;
  customerId: string;
  cutoff?: CutoffSettings | null;
  pauses: Pick<Pause, "from" | "to">[];
};

export type PausePlan = {
  error: null | "invalid" | "tooLong";
  days: number;
  /** One pause per vendor, each written through that vendor's own pause path. */
  create: { bid: string; customerId: string; id: string }[];
  /** Vendors whose cutoff for the first day has passed: nothing is written for them. */
  late: string[];
  /** Vendors where an existing pause already covers the whole range: nothing is written for them. */
  already: string[];
  /** Vendors where the range overlaps (but is not covered by) an existing pause. Overlapping days are skipped once. */
  overlap: string[];
};

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * What "Confirm pause" writes for one vendor or for all of them. Each vendor is checked against its own cutoff
 * (the rules check it again with server time) and the 90-day limit (also in the rules).
 */
export function planPauses(targets: PauseTarget[], from: string, to: string, now: Date = new Date()): PausePlan {
  const plan: PausePlan = { error: null, days: 0, create: [], late: [], already: [], overlap: [] };
  if (!isDay(from) || !isDay(to) || from > to) return { ...plan, error: "invalid" };
  plan.days = pauseLength(from, to);
  if (plan.days > MAX_PAUSE_DAYS) return { ...plan, error: "tooLong" };
  const seen = new Set<string>();
  for (const t of targets) {
    if (seen.has(t.bid)) continue;
    seen.add(t.bid);
    if (t.pauses.some((p) => p.from <= from && to <= p.to)) {
      plan.already.push(t.bid);
      continue;
    }
    if (!isOpenForChanges(from, t.cutoff ?? DEFAULT_CUTOFF, now)) {
      plan.late.push(t.bid);
      continue;
    }
    if (t.pauses.some((p) => p.from <= to && from <= p.to)) plan.overlap.push(t.bid);
    plan.create.push({ bid: t.bid, customerId: t.customerId, id: pauseId(t.customerId, from, to) });
  }
  return plan;
}

// ---------- All vendors: today's status and month so far ----------

/** What the customer's own plan says about one vendor's day (worked out on the device from plans, changes, pauses, holidays). */
export type DayPlanFlags = { scheduled: boolean; paused: boolean; skip: boolean; closed: null | "holiday" | "outOfStock" };

export type TodayStatus =
  | { kind: "delivered"; at: Date | null }
  | { kind: "notDelivered"; reason: string | null }
  | { kind: "skipped" }
  | { kind: "pending" }
  | { kind: "none" };

const toDate = (t: unknown): Date | null => {
  if (t instanceof Date) return t;
  const f = (t as { toDate?: () => Date } | null)?.toDate;
  return typeof f === "function" ? f.call(t) : null;
};

/** Today's status for one vendor: the vendor's delivery doc wins; without one, the customer's own plan decides. */
export function todayStatus(d: Pick<Delivery, "status" | "reason" | "markedAt"> | undefined, view: DayPlanFlags): TodayStatus {
  if (d?.status === "delivered") return { kind: "delivered", at: toDate(d.markedAt) };
  if (d?.status === "notDelivered") return { kind: "notDelivered", reason: d.reason ?? null };
  if (d?.status === "skipped" || (!d && view.scheduled && (view.paused || view.skip || view.closed))) return { kind: "skipped" };
  if (d || view.scheduled) return { kind: "pending" };
  return { kind: "none" };
}

export type MonthToDate = { month: string; paise: Paise; delivered: number; skipped: number; unpriced: boolean };

type DeliveryLike = Pick<Delivery, "businessId" | "date" | "status" | "lines" | "extras">;

/**
 * One vendor's month so far: delivered days up to `day` priced with that vendor's rates, rounded to the rupee once.
 * An estimate for the customer; the bill is made when the vendor closes the month. Deliveries of other vendors are
 * ignored even if they are passed in.
 */
export function monthToDate(bid: string, deliveries: DeliveryLike[], rates: RateLike[], day: string): MonthToDate {
  const month = day.slice(0, 7);
  const mine = deliveries.filter((d) => d.businessId === bid && d.date.slice(0, 7) === month && d.date <= day);
  let sum = 0;
  let unpriced = false;
  let delivered = 0;
  let skipped = 0;
  for (const d of mine) {
    if (d.status === "skipped") skipped++;
    if (d.status !== "delivered") continue;
    delivered++;
    const a = deliveryAmount(d, rates);
    sum += a.paise;
    if (a.unpriced > 0) unpriced = true;
  }
  return { month, paise: roundToRupee(Math.round(sum)), delivered, skipped, unpriced };
}

export type VendorSummaryInput = { bid: string; rates: RateLike[]; view: DayPlanFlags };
export type VendorSummaryRow = { bid: string; today: TodayStatus; month: MonthToDate };

/**
 * The "All vendors" summary: one row per vendor, in the switcher's order, each with its own status and month so far.
 * Deliberately has no total: bills and payments never mix vendors.
 */
export function allVendorsSummary(vendors: VendorSummaryInput[], deliveries: DeliveryLike[], day: string): VendorSummaryRow[] {
  return vendors.map((v) => {
    const d = deliveries.find((x) => x.businessId === v.bid && x.date === day) as (DeliveryLike & Pick<Delivery, "reason" | "markedAt">) | undefined;
    return { bid: v.bid, today: todayStatus(d, v.view), month: monthToDate(v.bid, deliveries, v.rates, day) };
  });
}
