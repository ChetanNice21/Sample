import type { Paise } from "./money";
import type { Delivery } from "./model";
import { deliveredPacks, rateOn, type RateLike } from "./rates";

/**
 * Optional purchase cost of an item, at businesses/{bid}/itemCosts/{itemId}. Owner-only: staff and customers can never
 * read it (rules). `amount` is paise paid per item unit ("per L") or, for an item with one pack size, per pack
 * ("per pack"). Used only to estimate profit; it never touches bills or the ledger.
 */
export interface ItemCost {
  businessId: string;
  itemId: string;
  per: "unit" | "pack";
  amount: Paise;
  /** Set when per = "pack": the pack the cost belongs to. Lines of other packs of the item stay uncosted. */
  packSizeId?: string | null;
  updatedAt?: unknown;
}

export type CostLike = Pick<ItemCost, "itemId" | "per" | "amount"> & { packSizeId?: string | null };

/** One item's share of a day: revenue and cost of the delivered lines that have a cost. */
export interface ProfitByItem {
  itemId: string;
  name: string;
  earnedPaise: number;
  costPaise: number;
}

export interface DayProfit {
  /** Revenue (selling rate of the day) of delivered lines that have a purchase cost. */
  earnedPaise: number;
  /** Cost of those same delivered quantities. */
  costPaise: number;
  /** Revenue of delivered lines with no purchase cost (not in the profit). */
  uncostedPaise: number;
  byItem: ProfitByItem[];
}

type Line = { itemId: string; itemName: string; packSizeId: string; unit?: string; packs: number; qty: number; delivered?: number | null };

/** Unrounded cost of one line (paise, may have fractions): summed per item, then rounded once. */
function rawLineCost(l: Line, cost: CostLike | undefined): number | null {
  if (!cost) return null;
  if (cost.per === "pack") {
    if (cost.packSizeId && cost.packSizeId !== l.packSizeId) return null;
    return cost.amount * deliveredPacks({ packs: l.packs, qty: l.qty, delivered: l.delivered ?? null });
  }
  // Per unit: price of the quantity actually delivered (a partial delivery counts for what was delivered).
  const qty = l.delivered != null ? l.delivered : l.qty;
  return cost.amount * qty;
}

/** Cost of one delivered line, whole paise; null when the item has no cost (or the cost is for another pack). */
export function lineCost(l: Line, cost: CostLike | undefined): Paise | null {
  const c = rawLineCost(l, cost);
  return c == null ? null : Math.round(c);
}

/**
 * Estimated profit of one day = revenue minus the cost of the delivered quantities. Only delivered days count; a
 * partial delivery counts for what was delivered, a one-time order (extra) counts like a line, and lines with no
 * rate or no cost are left out (revenue of the latter is returned as `uncostedPaise`). Whole paise: cost and revenue
 * are summed unrounded per item and rounded once there (no per-line drift), so the parts always add up to the totals.
 */
export function dayProfit(rows: Pick<Delivery, "date" | "status" | "lines" | "extras">[], rates: RateLike[], costs: CostLike[]): DayProfit {
  const byCost = new Map(costs.map((c) => [c.itemId, c]));
  const items = new Map<string, { name: string; earned: number; cost: number }>();
  let uncosted = 0;
  const add = (l: Line, rate: Paise | null, packs: number) => {
    if (rate == null) return; // no selling rate: not in revenue, so not in profit either
    const earned = rate * packs;
    const c = rawLineCost(l, byCost.get(l.itemId));
    if (c == null) {
      uncosted += earned;
      return;
    }
    const cur = items.get(l.itemId) ?? { name: l.itemName, earned: 0, cost: 0 };
    cur.earned += earned;
    cur.cost += c;
    items.set(l.itemId, cur);
  };
  for (const r of rows) {
    if (r.status !== "delivered") continue;
    for (const l of r.lines) add(l, rateOn(rates, l.itemId, l.packSizeId, r.date), deliveredPacks(l));
    // A one-time order or extra item is delivered in full with the day.
    for (const e of r.extras ?? []) add({ ...e, delivered: null }, rateOn(rates, e.itemId, e.packSizeId, r.date), e.packs);
  }
  const byItem = [...items.entries()].map(([itemId, v]) => ({ itemId, name: v.name, earnedPaise: Math.round(v.earned), costPaise: Math.round(v.cost) }));
  return {
    earnedPaise: byItem.reduce((n, i) => n + i.earnedPaise, 0),
    costPaise: byItem.reduce((n, i) => n + i.costPaise, 0),
    uncostedPaise: Math.round(uncosted),
    byItem,
  };
}

export const profitOf = (p: { earnedPaise: number; costPaise: number }): Paise => p.earnedPaise - p.costPaise;
