import { describe, expect, it } from "vitest";
import { applyOrderChange, billMessage, buildBill, cutoffAt, dayKey, firstOpenDay, formatMinutes, formatPaise, isOpenForChanges, isPausedOn, parseJoinInput, parsePackQty, parseRupees, pauseLength, roundToRupee, tomorrow } from "./index";

describe("money", () => {
  it("uses Indian grouping", () => {
    expect(formatPaise(12_500_000)).toBe("₹1,25,000");
    expect(formatPaise(234_050)).toBe("₹2,340.5");
    expect(formatPaise(120_000, { sign: true })).toBe("+₹1,200");
    expect(formatPaise(-5000)).toBe("−₹50");
  });
  it("rejects fractional paise", () => expect(() => formatPaise(1.5)).toThrow());
  it("rounds totals to the rupee", () => expect(roundToRupee(12_350)).toBe(12_400));
});

describe("dates", () => {
  it("uses the business timezone", () => {
    const lateUtc = new Date("2026-12-21T20:00:00Z"); // 01:30 IST on the 22nd
    expect(dayKey(lateUtc)).toBe("2026-12-22");
    expect(dayKey(lateUtc, "UTC")).toBe("2026-12-21");
    expect(tomorrow("Asia/Kolkata", lateUtc)).toBe("2026-12-23");
  });
});

describe("join codes", () => {
  it("parses codes and links", () => {
    expect(parseJoinInput("482 913")).toBe("482913");
    expect(parseJoinInput("https://doordelee.app/join/482913")).toBe("482913");
    expect(parseJoinInput("12345")).toBeNull();
  });
});

describe("randomJoinCode", () => {
  it("is always six digits", async () => {
    const { randomJoinCode } = await import("./index");
    for (let i = 0; i < 200; i++) expect(randomJoinCode()).toMatch(/^\d{6}$/);
  });
});

describe("pack sizes and rupees", () => {
  it("converts ml and g into the item's unit", () => {
    expect(parsePackQty("500 ml", "L")).toBe(0.5);
    expect(parsePackQty("1 L", "L")).toBe(1);
    expect(parsePackQty("250g", "kg")).toBe(0.25);
    expect(parsePackQty("1 packet", "packet")).toBe(1);
    expect(parsePackQty("2", "copy")).toBe(2);
    expect(parsePackQty("abc", "L")).toBeNull();
  });
  it("parses rupees to paise", () => {
    expect(parseRupees("₹40")).toBe(4000);
    expect(parseRupees("1,250.5")).toBe(125_050);
    expect(parseRupees("0")).toBeNull();
    expect(parseRupees("")).toBeNull();
  });
  it("formats minutes", () => {
    expect(formatMinutes(330)).toBe("5:30 AM");
    expect(formatMinutes(21 * 60)).toBe("9:00 PM");
    expect(formatMinutes(0)).toBe("12:00 AM");
  });
});

describe("schedules", () => {
  it("matches days", async () => {
    const { isScheduledOn } = await import("./index");
    expect(isScheduledOn({ kind: "daily" }, "2026-12-20")).toBe(true);
    expect(isScheduledOn({ kind: "weekdays" }, "2026-12-20")).toBe(false); // Sunday
    expect(isScheduledOn({ kind: "weekdays" }, "2026-12-21")).toBe(true);
    expect(isScheduledOn({ kind: "sundays" }, "2026-12-20")).toBe(true);
    expect(isScheduledOn({ kind: "alternate", anchor: "2026-12-20" }, "2026-12-22")).toBe(true);
    expect(isScheduledOn({ kind: "alternate", anchor: "2026-12-20" }, "2026-12-21")).toBe(false);
  });
});

describe("customer changes and cutoff", () => {
  const night = { cutoffMin: 21 * 60, cutoffApplies: "nightBefore" } as const;
  const same = { cutoffMin: 6 * 60, cutoffApplies: "sameDay" } as const;
  it("closes the evening before in IST", () => {
    expect(cutoffAt("2026-12-22", night).toISOString()).toBe("2026-12-21T15:30:00.000Z"); // 21:00 IST on the 21st
    expect(isOpenForChanges("2026-12-22", night, new Date("2026-12-21T15:29:00Z"))).toBe(true);
    expect(isOpenForChanges("2026-12-22", night, new Date("2026-12-21T15:30:00Z"))).toBe(false);
  });
  it("closes on the day itself for same-day cutoffs", () => {
    expect(cutoffAt("2026-12-22", same).toISOString()).toBe("2026-12-22T00:30:00.000Z");
  });
  it("finds the first open day", () => {
    expect(firstOpenDay(night, new Date("2026-12-21T10:00:00Z"))).toBe("2026-12-22"); // 15:30 IST
    expect(firstOpenDay(night, new Date("2026-12-21T16:00:00Z"))).toBe("2026-12-23"); // 21:30 IST
  });
  it("applies skips, quantities and pauses", () => {
    const line = { itemId: "m", itemName: "Milk", unit: "L", packSizeId: "p", packLabel: "500 ml", packs: 2, qty: 1, delivered: null };
    expect(applyOrderChange([line], undefined).status).toBe("pending");
    expect(applyOrderChange([line], { skip: true, lines: [] }).status).toBe("skipped");
    const r = applyOrderChange([line], { skip: false, lines: [{ itemId: "m", packSizeId: "p", qty: 3 }] });
    expect(r.lines[0]).toMatchObject({ packs: 3, qty: 1.5 });
    expect(applyOrderChange([line], { skip: false, lines: [{ itemId: "m", packSizeId: "p", qty: 0 }] }).status).toBe("skipped");
    expect(applyOrderChange([line], { skip: false, lines: [{ itemId: "m", packSizeId: "p", qty: 999 }] }).lines[0]?.packs).toBe(20);
    expect(isPausedOn([{ from: "2026-12-24", to: "2026-12-29" }], "2026-12-29")).toBe(true);
    expect(pauseLength("2026-12-24", "2026-12-29")).toBe(6);
  });
});

describe("bill", () => {
  const line = (packs: number, qty = packs) => ({ itemId: "m", itemName: "Milk", unit: "L", packSizeId: "p", packLabel: "1 L", packs, qty, delivered: null });
  const day = (date: string, status: "delivered" | "skipped" | "notDelivered" | "pending", packs = 1) => ({ date, status, lines: [line(packs)], extras: [] });
  const rates = [
    { itemId: "m", packSizeId: "p", effectiveFrom: "2026-01-01", amount: 7800 },
    { itemId: "m", packSizeId: "p", effectiveFrom: "2026-12-16", amount: 8000 },
  ];

  it("prices each day with its own rate and skips non-delivered days", () => {
    const b = buildBill({
      month: "2026-12",
      rates,
      ledger: [],
      deliveries: [day("2026-12-14", "skipped"), day("2026-12-15", "skipped"), day("2026-12-15", "delivered"), day("2026-12-16", "delivered"), day("2026-12-17", "notDelivered"), day("2026-11-30", "delivered")],
    });
    expect(b.lines.map((l) => [l.days, l.rate])).toEqual([[1, 7800], [1, 8000]]);
    expect(b.charges).toBe(15800);
    expect(b.skippedDays).toEqual([14, 15]);
  });

  it("applies payments oldest first and carries dues month by month", () => {
    const b = buildBill({
      month: "2026-12",
      rates,
      deliveries: [day("2026-12-16", "delivered")],
      ledger: [
        { type: "openingDue", amountPaise: 120000, period: "2026-10" },
        { type: "bill", amountPaise: 234000, period: "2026-11" },
        { type: "payment", amountPaise: -80000 },
        { type: "bill", amountPaise: 999900, period: "2026-12" },
      ],
    });
    expect(b.previous.map((r) => [r.period, r.due])).toEqual([["2026-10", 40000], ["2026-11", 234000]]);
    expect(b.previousTotal).toBe(274000);
    expect(b.total).toBe(274000 + 8000);
  });

  it("uses leftover credit against this month and writes the message", () => {
    const b = buildBill({ month: "2026-12", rates, deliveries: [day("2026-12-16", "delivered", 2)], ledger: [{ type: "openingDue", amountPaise: 5000, period: "before" }, { type: "payment", amountPaise: -10000 }] });
    expect(b.previous).toEqual([]);
    expect(b.creditApplied).toBe(5000);
    expect(b.total).toBe(11000);
    const msg = billMessage({ businessName: "Sharma Dairy", appName: "DoorDelee", customerName: "Mr. Patil", address: "Wing A, 302", bill: b, upiId: "s@upi" });
    expect(msg).toContain("Milk (1 L) × 2 packs in 1 day @ ₹80 = ₹160");
    expect(msg).toContain("Total payable: ₹110");
  });
});
