import { describe, expect, it } from "vitest";
import {
  allocateDues,
  applyEntry,
  billMessage,
  buildBill,
  dayRatesOn,
  deliveredPacks,
  dueFields,
  duesEntries,
  duesFromLedger,
  isoWeekday,
  lastDayOf,
  latestGeneralRate,
  ledgerEntryError,
  monthCharges,
  monthsToClose,
  nextMonth,
  overdueCutoff,
  paymentPreview,
  prevMonthKey,
  rateOn,
  roundCharges,
  sameDues,
  withDues,
  type LedgerEntryLike,
} from "./index";

const due = (amountPaise: number, period: string, type = "openingDue"): LedgerEntryLike => ({ type, amountPaise, period });
const pay = (rupees: number, period = "2026-12"): LedgerEntryLike => ({ type: "payment", amountPaise: -rupees * 100, period });

describe("oldest-first allocation", () => {
  const ledger = [due(120000, "2026-10", "bill"), due(50000, "before"), due(234000, "2026-11", "bill")];

  it("pays 'before the app' dues first, then months in order", () => {
    const { rows, leftoverCredit } = allocateDues([...ledger, pay(800)], "2026-12");
    expect(rows.map((r) => [r.period, r.paid, r.due])).toEqual([["2026-10", 30000, 90000], ["2026-11", 0, 234000]]);
    expect(leftoverCredit).toBe(0);
  });

  it("handles partial payments that end inside a month", () => {
    const { rows } = allocateDues([...ledger, pay(500), pay(1300)], "2026-12");
    expect(rows).toEqual([{ period: "2026-11", billed: 234000, paid: 10000, due: 224000 }]);
    const { rows: r2 } = allocateDues([...ledger, pay(500), { type: "payment", amountPaise: -119999 }], "2026-12");
    expect(r2.map((r) => [r.period, r.due])).toEqual([["2026-10", 1], ["2026-11", 234000]]);
  });

  it("keeps overpayment as credit and ignores the bill month and later", () => {
    const { rows, leftoverCredit } = allocateDues([...ledger, due(99900, "2026-12", "bill"), pay(5000)], "2026-12");
    expect(rows).toEqual([]);
    expect(leftoverCredit).toBe(500000 - 404000);
  });

  it("previews what a payment clears", () => {
    const d = duesFromLedger(ledger);
    expect(paymentPreview(d, 70000)).toEqual({ rows: [{ period: "before", applied: 50000, cleared: true }, { period: "2026-10", applied: 20000, cleared: false }], advance: 0 });
    expect(paymentPreview(d, 500000).advance).toBe(96000);
  });
});

describe("dues cache", () => {
  const ledger = [due(120000, "2026-10", "bill"), due(50000, "before"), pay(700), { type: "adjustment", amountPaise: 2500, period: "2026-10" }, due(3, "2026-11", "bill")];

  it("matches the ledger entry by entry, and rebuilds the same", () => {
    let d = duesFromLedger([]);
    for (const e of ledger) d = applyEntry(d, e);
    expect(d).toEqual({ debits: { "2026-10": 122500, before: 50000, "2026-11": 3 }, credits: 70000 });
    expect(sameDues(d, duesFromLedger([...ledger].reverse()))).toBe(true);
    expect(sameDues(d, applyEntry(d, pay(1)))).toBe(false);
  });

  it("gives the same bill from the cache as from the ledger", () => {
    const charges = { month: "2026-12", lines: [], skippedDays: [], unpriced: 0, charges: 5000 };
    expect(withDues(charges, duesEntries(duesFromLedger(ledger)))).toEqual(withDues(charges, ledger));
  });

  it("stores the balance and the oldest unpaid period", () => {
    expect(dueFields(duesFromLedger(ledger))).toEqual({ duePaise: 102503, dueSince: "2026-10" });
    expect(dueFields(duesFromLedger([due(50000, "before")]))).toEqual({ duePaise: 50000, dueSince: "0000-00" });
    expect(dueFields(duesFromLedger([due(50000, "before"), pay(600)]))).toEqual({ duePaise: -10000, dueSince: null });
    expect(dueFields(undefined)).toEqual({ duePaise: 0, dueSince: null });
  });

  it("ignores zero and fractional amounts", () => {
    expect(applyEntry(undefined, { type: "adjustment", amountPaise: 0, period: "2026-10" })).toEqual({ debits: {}, credits: 0 });
    expect(applyEntry(undefined, { type: "adjustment", amountPaise: 1.5, period: "2026-10" })).toEqual({ debits: {}, credits: 0 });
  });

  it("finds customers due for 2+ months", () => {
    expect(overdueCutoff("2026-12")).toBe("2026-10");
    expect(overdueCutoff("2027-01")).toBe("2026-11");
    expect("2026-10" <= overdueCutoff("2026-12")).toBe(true);
    expect("2026-11" <= overdueCutoff("2026-12")).toBe(false);
    expect("0000-00" <= overdueCutoff("2026-12")).toBe(true);
  });
});

describe("charges dated in the bill's own month", () => {
  const charges = { month: "2026-12", lines: [], skippedDays: [], unpriced: 0, charges: 240000 };
  it("adds an extra charge for this month on top, once the month is open or closed", () => {
    const extra = { type: "adjustment", amountPaise: 5000, period: "2026-12" };
    expect(withDues(charges, [extra]).total).toBe(245000);
    expect(withDues(charges, [extra]).otherCharges).toBe(5000);
    // Closed: the month's own bill entry is in the ledger and equals the charges, so it is not counted twice.
    const closed = [extra, { type: "bill", amountPaise: 240000, period: "2026-12" }];
    expect(withDues(charges, closed).total).toBe(245000);
    expect(withDues(charges, duesEntries(duesFromLedger(closed)), { billInLedger: 240000 }).total).toBe(245000);
    // A payment covers the extra charge too.
    expect(withDues(charges, [...closed, pay(2450)]).total).toBe(0);
  });
});

describe("months and entries", () => {
  it("walks months across the year end", () => {
    expect(nextMonth("2026-12")).toBe("2027-01");
    expect(prevMonthKey("2027-01")).toBe("2026-12");
    expect(lastDayOf("2028-02")).toBe("2028-02-29");
    expect(lastDayOf("2026-11")).toBe("2026-11-30");
  });

  it("lists months to close in order, never the current one", () => {
    expect(monthsToClose(null, "2026-10", "2026-12")).toEqual(["2026-10", "2026-11"]);
    expect(monthsToClose("2026-11", "2026-10", "2026-12")).toEqual([]);
    expect(monthsToClose("2026-10", "2026-10", "2027-01")).toEqual(["2026-11", "2026-12"]);
    expect(monthsToClose(null, "2026-12", "2026-12")).toEqual([]);
    expect(monthsToClose(null, "2020-01", "2026-12", 3)).toEqual(["2020-01", "2020-02", "2020-03"]);
  });

  it("validates entries like the rules do", () => {
    expect(ledgerEntryError({ type: "payment", amountPaise: -100, period: "2026-12" })).toBeNull();
    expect(ledgerEntryError({ type: "payment", amountPaise: 100, period: "2026-12" })).not.toBeNull();
    expect(ledgerEntryError({ type: "openingDue", amountPaise: 100, period: "before" })).toBeNull();
    expect(ledgerEntryError({ type: "openingDue", amountPaise: 100, period: "2026-13" })).not.toBeNull();
    expect(ledgerEntryError({ type: "adjustment", amountPaise: 0, period: "2026-12" })).not.toBeNull();
    expect(ledgerEntryError({ type: "adjustment", amountPaise: 10.5, period: "2026-12" })).not.toBeNull();
  });
});

describe("rounding (paise)", () => {
  it("rounds only the month total, once", () => {
    expect(roundCharges([149.5])).toBe(100);
    expect(roundCharges([150])).toBe(200);
    expect(roundCharges([0.1 * 3 * 500])).toBe(200); // 150.00000000000003: float noise, still ₹1.50 → ₹2
    expect(roundCharges([149.99999999])).toBe(200); // noise just under a half rupee is not a real 149 paise
    expect(roundCharges([4537 * 0.5, 4537 * 0.5])).toBe(4500);
    expect(roundCharges([])).toBe(0);
  });

  it("bills partial deliveries by the packs actually delivered", () => {
    expect(deliveredPacks({ packs: 3, qty: 0.3, delivered: null })).toBe(3);
    expect(deliveredPacks({ packs: 3, qty: 0.3, delivered: 0.3 })).toBe(3);
    expect(deliveredPacks({ packs: 2, qty: 1, delivered: 0.5 })).toBe(1);
    const c = monthCharges("2026-12", [{ date: "2026-12-02", status: "delivered", extras: [], lines: [{ itemId: "m", itemName: "Milk", unit: "L", packSizeId: "h", packLabel: "100 ml", packs: 3, qty: 0.3, delivered: 0.3 }] }], [
      { itemId: "m", packSizeId: "h", effectiveFrom: "2026-01-01", amount: 1050 },
    ]);
    expect(c.lines[0]!.amount).toBe(3150);
    expect(c.charges).toBe(3200);
  });
});

describe("rates over time and by day", () => {
  const paper = (date: string) => ({
    date,
    status: "delivered" as const,
    extras: [],
    lines: [{ itemId: "np", itemName: "Newspaper", unit: "copy", packSizeId: "c", packLabel: "1 copy", packs: 1, qty: 1, delivered: null }],
  });
  const rates = [
    { itemId: "np", packSizeId: "c", effectiveFrom: "2026-01-01", amount: 600 },
    { itemId: "np", packSizeId: "c", effectiveFrom: "2026-01-01", amount: 1000, weekdays: [7] },
    { itemId: "np", packSizeId: "c", effectiveFrom: "2026-12-10", amount: 700 },
    { itemId: "np", packSizeId: "c", effectiveFrom: "2027-01-01", amount: 900 },
  ];

  it("knows weekdays", () => {
    expect(isoWeekday("2026-12-06")).toBe(7);
    expect(isoWeekday("2026-12-21")).toBe(1);
  });

  it("uses the Sunday rate on Sundays and the normal rate in force on other days", () => {
    expect(rateOn(rates, "np", "c", "2026-12-01")).toBe(600);
    expect(rateOn(rates, "np", "c", "2026-12-06")).toBe(1000);
    expect(rateOn(rates, "np", "c", "2026-12-10")).toBe(700);
    expect(rateOn(rates, "np", "c", "2026-12-13")).toBe(1000);
    expect(rateOn(rates, "np", "c", "2025-12-31")).toBeNull();
  });

  it("bills a mid-month change and Sundays as separate lines", () => {
    const b = buildBill({ month: "2026-12", rates, ledger: [], deliveries: ["2026-12-01", "2026-12-06", "2026-12-09", "2026-12-10", "2026-12-13", "2026-12-14"].map(paper) });
    expect(b.lines.map((l) => [l.rate, l.days])).toEqual([[600, 2], [1000, 2], [700, 2]]);
    expect(b.charges).toBe(600 * 2 + 1000 * 2 + 700 * 2);
    expect(billMessage({ businessName: "Paper", appName: "DoorDelee", customerName: "A", address: "", bill: b })).toContain("Newspaper (1 copy) × 2 days @ ₹10 = ₹20");
  });

  it("ends a Sunday rate when it is cleared, and a newer Sunday rate replaces it", () => {
    const cleared = [...rates, { itemId: "np", packSizeId: "c", effectiveFrom: "2026-12-12", amount: 0, weekdays: [7], cleared: true }];
    expect(rateOn(cleared, "np", "c", "2026-12-06")).toBe(1000);
    expect(rateOn(cleared, "np", "c", "2026-12-13")).toBe(700);
    const raised = [...rates, { itemId: "np", packSizeId: "c", effectiveFrom: "2026-12-12", amount: 1200, weekdays: [6, 7] }];
    expect(rateOn(raised, "np", "c", "2026-12-13")).toBe(1200);
    expect(rateOn(raised, "np", "c", "2026-12-12")).toBe(1200);
    expect(dayRatesOn(raised, "np", "c", "2026-12-13")).toEqual({ 6: 1200, 7: 1200 });
    expect(dayRatesOn(cleared, "np", "c", "2026-12-13")).toEqual({});
  });

  it("breaks same-day ties by creation time, and the wizard ignores day rates", () => {
    const tie = [
      { itemId: "m", packSizeId: "p", effectiveFrom: "2026-12-01", amount: 7800, createdAt: 2 },
      { itemId: "m", packSizeId: "p", effectiveFrom: "2026-12-01", amount: 7500, createdAt: 1 },
    ];
    expect(rateOn(tie, "m", "p", "2026-12-05")).toBe(7800);
    expect(rateOn([...tie].reverse(), "m", "p", "2026-12-05")).toBe(7800);
    expect(latestGeneralRate(rates, "np", "c")?.amount).toBe(900);
  });
});
