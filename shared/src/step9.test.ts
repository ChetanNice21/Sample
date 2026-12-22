import { describe, expect, it } from "vitest";
import { calendarDaysBetween, dayProfit, recentMonths, today, type CostLike, type RateLike } from "./index";

// Phase 3 Step 9 review: IST month lists and day counts, and profit cost rounding.

describe("recentMonths: India time, whatever the device timezone", () => {
  it("lists this month first, crossing the year", () => {
    expect(recentMonths(3, "Asia/Kolkata", new Date("2026-02-10T06:00:00Z"))).toEqual(["2026-02", "2026-01", "2025-12"]);
  });
  it("on 1 January 00:30 IST (31 December in UTC) the current month is already January", () => {
    const now = new Date("2025-12-31T19:00:00Z"); // 2026-01-01 00:30 IST
    expect(today("Asia/Kolkata", now)).toBe("2026-01-01");
    expect(recentMonths(2, "Asia/Kolkata", now)).toEqual(["2026-01", "2025-12"]);
  });
  it("on the last evening of a month after 18:30 UTC it is still that month in India until midnight IST", () => {
    expect(recentMonths(1, "Asia/Kolkata", new Date("2026-03-31T18:00:00Z"))).toEqual(["2026-03"]); // 23:30 IST
    expect(recentMonths(1, "Asia/Kolkata", new Date("2026-03-31T18:31:00Z"))).toEqual(["2026-04"]); // 00:01 IST
  });
});

describe("calendarDaysBetween: IST calendar days", () => {
  it("counts a backup at 23:50 IST as yesterday at 00:10 IST", () => {
    expect(calendarDaysBetween(new Date("2026-12-21T18:20:00Z"), new Date("2026-12-21T18:40:00Z"))).toBe(1);
  });
  it("is 0 within one IST day even across a UTC midnight", () => {
    expect(calendarDaysBetween(new Date("2026-12-21T20:00:00Z"), new Date("2026-12-22T05:00:00Z"))).toBe(0);
  });
  it("counts across a month end", () => {
    expect(calendarDaysBetween(new Date("2026-01-30T06:00:00Z"), new Date("2026-03-01T06:00:00Z"))).toBe(30);
  });
});

describe("dayProfit: cost rounded once per item, not per line", () => {
  it("half-litre lines at an odd per-litre cost do not drift by half a paisa each", () => {
    const rates: RateLike[] = [{ itemId: "milk", packSizeId: "h", effectiveFrom: "2026-01-01", amount: 3000 }];
    const costs: CostLike[] = [{ itemId: "milk", per: "unit", amount: 4801 }];
    const row = (i: number) => ({
      date: "2026-12-01", status: "delivered" as const, extras: [],
      lines: [{ itemId: "milk", itemName: "Milk", unit: "L", packSizeId: "h", packLabel: "500 ml", packs: 1, qty: 0.5, delivered: null, _i: i }],
    });
    const p = dayProfit(Array.from({ length: 200 }, (_, i) => row(i)), rates, costs);
    // 200 × 0.5 L × 4801 paise = 480100 exactly; per-line rounding would give 200 × 2401 = 480200.
    expect(p.costPaise).toBe(480100);
    expect(p.earnedPaise).toBe(600000);
  });
});
