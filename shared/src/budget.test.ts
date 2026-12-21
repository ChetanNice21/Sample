import { describe, expect, it } from "vitest";
import { chunks, latestPlans, sumByCustomer, TtlCache, type Plan } from "./index";

const plan = (customerId: string, effectiveFrom: string): Plan => ({ businessId: "b", customerId, effectiveFrom, schedule: { kind: "daily" }, items: [] });

describe("free-plan helpers", () => {
  it("chunks for in-queries of 30", () => {
    const ids = Array.from({ length: 65 }, (_, i) => `c${i}`);
    expect(chunks(ids).map((c) => c.length)).toEqual([30, 30, 5]);
    expect(chunks([])).toEqual([]);
    expect(() => chunks([1], 0)).toThrow();
  });

  it("sums ledger entries per customer, credits included", () => {
    expect(sumByCustomer([
      { customerId: "a", amountPaise: 5000 },
      { customerId: "a", amountPaise: -2000 },
      { customerId: "b", amountPaise: -100 },
    ])).toEqual({ a: 3000, b: -100 });
  });

  it("picks the plan in force, ignoring future plans when a day is given", () => {
    const all = [plan("a", "2026-12-01"), plan("a", "2026-12-20"), plan("a", "2026-12-25"), plan("b", "2026-11-01")];
    expect(latestPlans(all).get("a")?.effectiveFrom).toBe("2026-12-25");
    expect(latestPlans(all, "2026-12-21").get("a")?.effectiveFrom).toBe("2026-12-20");
    expect(latestPlans(all, "2026-10-01").size).toBe(0);
  });

  it("caches loads until they expire or are dropped, and never keeps a failure", async () => {
    let t = 0;
    const cache = new TtlCache(() => t);
    let calls = 0;
    const load = () => Promise.resolve(++calls);
    expect(await cache.get("rates:b1", 1000, load)).toBe(1);
    t = 999;
    expect(await cache.get("rates:b1", 1000, load)).toBe(1);
    t = 1000;
    expect(await cache.get("rates:b1", 1000, load)).toBe(2);
    cache.drop("rates:");
    expect(await cache.get("rates:b1", 1000, load)).toBe(3);
    await expect(cache.get("x", 1000, () => Promise.reject(new Error("offline")))).rejects.toThrow();
    expect(await cache.get("x", 1000, load)).toBe(4);
  });
});
