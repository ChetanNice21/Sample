import type { Paise } from "./money";
import type { Delivery, Rate } from "./model";

type RateLike = Pick<Rate, "itemId" | "packSizeId" | "effectiveFrom" | "amount">;

/** Price of one pack on a day: the latest rate whose effectiveFrom is on or before it. Null when none applies. */
export function rateOn(rates: RateLike[], itemId: string, packSizeId: string, day: string): Paise | null {
  let best: RateLike | null = null;
  for (const r of rates) {
    if (r.itemId === itemId && r.packSizeId === packSizeId && r.effectiveFrom <= day && (!best || r.effectiveFrom >= best.effectiveFrom)) best = r;
  }
  return best ? best.amount : null;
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
    const perPack = l.packs > 0 ? l.qty / l.packs : 1;
    paise += rate * ((l.delivered ?? l.qty) / perPack);
  }
  for (const e of d.extras ?? []) {
    const rate = rateOn(rates, e.itemId, e.packSizeId, d.date);
    if (rate == null) unpriced++;
    else paise += rate * e.packs;
  }
  return { paise, unpriced };
}
