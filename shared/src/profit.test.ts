import { describe, expect, it } from "vitest";
import { dayProfit, deliveryAmount, lineCost, profitOf, type CostLike, type Delivery, type RateLike } from "./index";

const rates: RateLike[] = [
  { itemId: "milk", packSizeId: "1l", effectiveFrom: "2026-01-01", amount: 6000 },
  { itemId: "milk", packSizeId: "1l", effectiveFrom: "2026-12-10", amount: 6500 },
  { itemId: "curd", packSizeId: "400", effectiveFrom: "2026-01-01", amount: 3000 },
  { itemId: "ghee", packSizeId: "500", effectiveFrom: "2026-01-01", amount: 35000 },
];
const costs: CostLike[] = [
  { itemId: "milk", per: "unit", amount: 5200 },
  { itemId: "curd", per: "pack", amount: 2600, packSizeId: "400" },
];
const milk = (packs: number, delivered: number | null = null) => ({ itemId: "milk", itemName: "Milk", unit: "L", packSizeId: "1l", packLabel: "1 L", packs, qty: packs, delivered });
const curd = (packs: number) => ({ itemId: "curd", itemName: "Curd", unit: "kg", packSizeId: "400", packLabel: "400 g", packs, qty: packs * 0.4, delivered: null });
const day = (date: string, status: Delivery["status"], lines: Delivery["lines"], extras: Delivery["extras"] = []) => ({ date, status, lines, extras });

describe("estimated profit = revenue minus cost of delivered quantities", () => {
  it("one delivered day: revenue, cost and profit add up", () => {
    const p = dayProfit([day("2026-12-05", "delivered", [milk(2), curd(1)])], rates, costs);
    expect(p.earnedPaise).toBe(2 * 6000 + 3000);
    expect(p.costPaise).toBe(2 * 5200 + 2600);
    expect(profitOf(p)).toBe(15000 - 13000);
    expect(p.uncostedPaise).toBe(0);
    expect(p.byItem.map((i) => [i.itemId, i.earnedPaise - i.costPaise])).toEqual([["milk", 1600], ["curd", 400]]);
  });

  it("not delivered, pending and skipped days earn and cost nothing", () => {
    const rows = (["notDelivered", "pending", "skipped"] as const).map((s) => day("2026-12-05", s, [milk(3)]));
    expect(dayProfit(rows, rates, costs)).toMatchObject({ earnedPaise: 0, costPaise: 0, uncostedPaise: 0, byItem: [] });
  });

  it("a partial delivery counts only what was delivered", () => {
    const p = dayProfit([day("2026-12-05", "delivered", [milk(2, 1.5)])], rates, costs);
    expect(p.earnedPaise).toBe(1.5 * 6000);
    expect(p.costPaise).toBe(1.5 * 5200);
  });

  it("the selling rate of the day is used (a rate change keeps old days as they were)", () => {
    const before = dayProfit([day("2026-12-09", "delivered", [milk(1)])], rates, costs);
    const after = dayProfit([day("2026-12-10", "delivered", [milk(1)])], rates, costs);
    expect(profitOf(before)).toBe(800);
    expect(profitOf(after)).toBe(1300);
  });

  it("a one-time order (extra) counts like a delivered line", () => {
    const ghee = { itemId: "ghee", itemName: "Ghee", unit: "kg", packSizeId: "500", packLabel: "500 g", packs: 2, qty: 1, unit2: "" };
    const withCost: CostLike[] = [...costs, { itemId: "ghee", per: "unit", amount: 52000 }];
    const p = dayProfit([day("2026-12-05", "delivered", [milk(1)], [ghee as never])], rates, withCost);
    expect(p.byItem.find((i) => i.itemId === "ghee")).toMatchObject({ earnedPaise: 70000, costPaise: 52000 });
  });

  it("items without a cost stay out of the profit and are counted as uncosted revenue", () => {
    const p = dayProfit([day("2026-12-05", "delivered", [milk(1), curd(1)])], rates, [costs[0]!]);
    expect(p.earnedPaise).toBe(6000);
    expect(p.costPaise).toBe(5200);
    expect(p.uncostedPaise).toBe(3000);
  });

  it("a delivered line with no selling rate is not in revenue or profit", () => {
    const p = dayProfit([day("2026-12-05", "delivered", [milk(1)])], [], costs);
    expect(p).toMatchObject({ earnedPaise: 0, costPaise: 0, uncostedPaise: 0 });
  });

  it("a pack cost belongs to its pack only", () => {
    expect(lineCost({ ...curd(1), packSizeId: "other" }, costs[1])).toBeNull();
    expect(lineCost(curd(3), costs[1])).toBe(7800);
  });

  it("paise rounding: each line's cost is rounded once, so the parts add up to the totals", () => {
    // 0.4 kg at 65.55 rupees per kg = 2622 paise; three separate days must not drift.
    const unit: CostLike[] = [{ itemId: "curd", per: "unit", amount: 6555 }];
    const rows = [1, 2, 3].map(() => day("2026-12-05", "delivered", [curd(1)]));
    const p = dayProfit(rows, rates, unit);
    expect(p.costPaise).toBe(3 * Math.round(6555 * 0.4));
    expect(p.byItem.reduce((n, i) => n + i.costPaise, 0)).toBe(p.costPaise);
    expect(Number.isInteger(p.costPaise) && Number.isInteger(p.earnedPaise)).toBe(true);
  });

  it("revenue matches the earned figure of the same rows (deliveryAmount) when every item has a cost", () => {
    const rows = [day("2026-12-05", "delivered", [milk(2), curd(1)]), day("2026-12-05", "delivered", [milk(1, 0.5)])];
    const total = rows.reduce((n, r) => n + deliveryAmount(r, rates).paise, 0);
    expect(dayProfit(rows, rates, costs).earnedPaise).toBe(Math.round(total));
  });
});
