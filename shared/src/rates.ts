import type { Paise } from "./money";
import type { Delivery, Rate } from "./model";
import { isoWeekday } from "./schedule";

/** The parts of a rate doc the pricing needs. `weekdays` (ISO, 1 = Mon … 7 = Sun) makes it a day-specific rate. */
export type RateLike = Pick<Rate, "itemId" | "packSizeId" | "effectiveFrom" | "amount"> & {
  weekdays?: number[] | null;
  /** A day-specific rate with `cleared` ends the earlier day rate for those weekdays (the normal rate applies again). */
  cleared?: boolean;
  createdAt?: unknown;
};

/** Firestore Timestamp, millis or a pending server timestamp (null = just written here, so the newest). */
function millis(at: unknown): number {
  if (typeof at === "number") return at;
  const t = (at as { toMillis?: () => number } | null | undefined)?.toMillis?.();
  return typeof t === "number" ? t : Number.MAX_SAFE_INTEGER;
}

/** True when `a` replaces `b`: a later effectiveFrom, or the same day and created later (ties keep the newest). */
export function isNewerRate(a: RateLike, b: RateLike): boolean {
  if (a.effectiveFrom !== b.effectiveFrom) return a.effectiveFrom > b.effectiveFrom;
  return millis(a.createdAt) >= millis(b.createdAt);
}

const isDayRate = (r: RateLike) => Array.isArray(r.weekdays) && r.weekdays.length > 0;

/**
 * Price of one pack on a day. A day-specific rate for that weekday (latest effectiveFrom on or before the day) comes
 * first, unless it was cleared; then the latest normal rate on or before the day. Null when no rate applies.
 */
export function rateOn(rates: RateLike[], itemId: string, packSizeId: string, day: string): Paise | null {
  const wd = isoWeekday(day);
  let general: RateLike | null = null;
  let special: RateLike | null = null;
  for (const r of rates) {
    if (r.itemId !== itemId || r.packSizeId !== packSizeId || r.effectiveFrom > day) continue;
    if (isDayRate(r)) {
      if (r.weekdays!.includes(wd) && (!special || isNewerRate(r, special))) special = r;
    } else if (!general || isNewerRate(r, general)) general = r;
  }
  if (special && !special.cleared) return special.amount;
  return general ? general.amount : null;
}

/** The newest normal (not day-specific) rate of a pack, whatever its date: what the wizard shows and edits. */
export function latestGeneralRate<T extends RateLike>(rates: T[], itemId: string, packSizeId: string): T | null {
  let best: T | null = null;
  for (const r of rates) {
    if (r.itemId !== itemId || r.packSizeId !== packSizeId || isDayRate(r)) continue;
    if (!best || isNewerRate(r, best)) best = r;
  }
  return best;
}

/** Day-specific rates in force on `day` for one pack: weekday → paise (cleared ones left out). */
export function dayRatesOn(rates: RateLike[], itemId: string, packSizeId: string, day: string): Record<number, Paise> {
  const out: Record<number, Paise> = {};
  for (let wd = 1; wd <= 7; wd++) {
    let best: RateLike | null = null;
    for (const r of rates) {
      if (r.itemId !== itemId || r.packSizeId !== packSizeId || r.effectiveFrom > day || !isDayRate(r) || !r.weekdays!.includes(wd)) continue;
      if (!best || isNewerRate(r, best)) best = r;
    }
    if (best && !best.cleared) out[wd] = best.amount;
  }
  return out;
}

/**
 * What one delivery costs, unrounded paise (round only the month total). Only delivered days cost anything;
 * a partial delivery is charged for what was delivered. Lines with no rate are left out and counted in `unpriced`.
 */
export function deliveryAmount(d: Pick<Delivery, "date" | "status" | "lines" | "extras">, rates: RateLike[]): { paise: number; unpriced: number } {
  if (d.status !== "delivered") return { paise: 0, unpriced: 0 };
  let paise = 0;
  let unpriced = 0;
  for (const l of d.lines) {
    const rate = rateOn(rates, l.itemId, l.packSizeId, d.date);
    if (rate == null) {
      unpriced++;
      continue;
    }
    paise += rate * deliveredPacks(l);
  }
  for (const e of d.extras ?? []) {
    const rate = rateOn(rates, e.itemId, e.packSizeId, d.date);
    if (rate == null) unpriced++;
    else paise += rate * e.packs;
  }
  return { paise, unpriced };
}

/**
 * Packs actually delivered on a line. A partial delivery stores the quantity in the item's unit, so it is turned back
 * into packs; float noise (0.3 / 0.1 = 2.9999…) is cut at 6 decimals so 3 packs bill as exactly 3.
 */
export function deliveredPacks(l: { packs: number; qty: number; delivered: number | null }): number {
  if (l.delivered == null) return l.packs;
  const perPack = l.packs > 0 && l.qty > 0 ? l.qty / l.packs : 1;
  return Math.round((l.delivered / perPack) * 1e6) / 1e6;
}
