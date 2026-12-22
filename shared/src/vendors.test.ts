import { describe, expect, it } from "vitest";
import type { Delivery } from "./model";
import { cutoffAt, DEFAULT_CUTOFF } from "./orders";
import { allVendorsSummary, monthToDate, orderLinks, pauseId, planPauses, todayStatus, type DayPlanFlags } from "./vendors";

const ts = (ms: number) => ({ toMillis: () => ms });
const line = (packs: number, delivered: number | null = null) => ({
  itemId: "milk", itemName: "Milk", unit: "L", packSizeId: "p1", packLabel: "1 L", packs, qty: packs, delivered,
});
type D = Pick<Delivery, "businessId" | "date" | "status" | "lines" | "extras" | "reason" | "markedAt">;
const del = (businessId: string, date: string, status: Delivery["status"], packs = 1, extra: Partial<D> = {}): D => ({
  businessId, date, status, lines: [line(packs)], extras: [], reason: null, markedAt: null, ...extra,
});
const rate = (amount: number, effectiveFrom = "2026-01-01") => ({ itemId: "milk", packSizeId: "p1", effectiveFrom, amount });
const plain: DayPlanFlags = { scheduled: true, paused: false, skip: false, closed: null };

describe("orderLinks", () => {
  it("keeps the order links were made in, so colours do not move when a vendor is added", () => {
    const links = [
      { businessId: "aaa", linkedAt: ts(300) },
      { businessId: "zzz", linkedAt: ts(100) },
      { businessId: "mmm", linkedAt: null }, // just approved, server time not back yet
    ];
    expect(orderLinks(links).map((l) => l.businessId)).toEqual(["zzz", "aaa", "mmm"]);
  });
  it("breaks ties by business id and drops duplicates", () => {
    const links = [
      { businessId: "b", linkedAt: ts(1) },
      { businessId: "a", linkedAt: ts(1) },
      { businessId: "a", linkedAt: ts(5) },
    ];
    expect(orderLinks(links).map((l) => l.businessId)).toEqual(["a", "b"]);
  });
  it("does not change the input", () => {
    const links = [{ businessId: "b", linkedAt: ts(2) }, { businessId: "a", linkedAt: ts(1) }];
    orderLinks(links);
    expect(links[0]!.businessId).toBe("b");
  });
});

describe("planPauses (Pause all vendors)", () => {
  // 22 Dec 2026, 10:00 IST: changes for 23 Dec are open until 21:00 tonight.
  const now = new Date("2026-12-22T04:30:00Z");
  const a = { bid: "A", customerId: "c1", cutoff: DEFAULT_CUTOFF, pauses: [] };
  const b = { bid: "B", customerId: "k7", cutoff: { cutoffMin: 18 * 60, cutoffApplies: "nightBefore" as const }, pauses: [] };

  it("creates one separate pause per vendor, each with that vendor's own customer id and a deterministic id", () => {
    const p = planPauses([a, b], "2026-12-24", "2026-12-29", now);
    expect(p.error).toBeNull();
    expect(p.days).toBe(6);
    expect(p.create).toEqual([
      { bid: "A", customerId: "c1", id: "c1_2026-12-24_2026-12-29" },
      { bid: "B", customerId: "k7", id: "k7_2026-12-24_2026-12-29" },
    ]);
    expect(pauseId("c1", "2026-12-24", "2026-12-29")).toBe("c1_2026-12-24_2026-12-29");
  });

  it("checks each vendor's own cutoff: a vendor whose cutoff passed is left out, the others still pause", () => {
    // 22 Dec, 19:00 IST: A (21:00) is still open for the 23rd, B (18:00) is not.
    const evening = new Date("2026-12-22T13:30:00Z");
    const p = planPauses([a, b], "2026-12-23", "2026-12-25", evening);
    expect(p.create.map((c) => c.bid)).toEqual(["A"]);
    expect(p.late).toEqual(["B"]);
    // Exactly at the cutoff it is closed (the rules use request.time < closes).
    expect(planPauses([a], "2026-12-23", "2026-12-23", cutoffAt("2026-12-23", DEFAULT_CUTOFF)).late).toEqual(["A"]);
  });

  it("uses the default cutoff when a vendor's profile has not loaded", () => {
    const p = planPauses([{ ...a, cutoff: null }], "2026-12-23", "2026-12-23", new Date("2026-12-22T15:31:00Z")); // 21:01 IST
    expect(p.late).toEqual(["A"]);
  });

  it("allows 90 days, refuses 91, and refuses a backwards or malformed range without writing anything", () => {
    expect(planPauses([a], "2027-01-01", "2027-03-31", now)).toMatchObject({ error: null, days: 90 });
    expect(planPauses([a, b], "2027-01-01", "2027-04-01", now)).toMatchObject({ error: "tooLong", create: [] });
    expect(planPauses([a], "2026-12-29", "2026-12-24", now)).toMatchObject({ error: "invalid", create: [] });
    expect(planPauses([a], "24/12/2026", "2026-12-29", now)).toMatchObject({ error: "invalid", create: [] });
  });

  it("skips a vendor already paused for the whole range (a retried Pause all), notes partial overlaps", () => {
    const p = planPauses(
      [
        { ...a, pauses: [{ from: "2026-12-24", to: "2026-12-29" }] },
        { ...b, pauses: [{ from: "2026-12-28", to: "2027-01-02" }] },
      ],
      "2026-12-24",
      "2026-12-29",
      now,
    );
    expect(p.already).toEqual(["A"]);
    expect(p.overlap).toEqual(["B"]);
    expect(p.create.map((c) => c.bid)).toEqual(["B"]);
  });

  it("never writes two pauses for the same vendor", () => {
    expect(planPauses([a, a], "2026-12-24", "2026-12-25", now).create).toHaveLength(1);
  });
});

describe("todayStatus", () => {
  it("the vendor's delivery doc wins: delivered with time, not delivered with reason", () => {
    const at = new Date("2026-12-22T01:12:00Z");
    expect(todayStatus({ status: "delivered", reason: null, markedAt: { toDate: () => at } }, plain)).toEqual({ kind: "delivered", at });
    expect(todayStatus({ status: "notDelivered", reason: "Door locked", markedAt: null }, plain)).toEqual({ kind: "notDelivered", reason: "Door locked" });
    expect(todayStatus({ status: "skipped", reason: null, markedAt: null }, plain)).toEqual({ kind: "skipped" });
    expect(todayStatus({ status: "pending", reason: null, markedAt: null }, { ...plain, scheduled: false })).toEqual({ kind: "pending" });
  });
  it("without a sheet yet, the customer's own plan decides", () => {
    expect(todayStatus(undefined, plain)).toEqual({ kind: "pending" });
    expect(todayStatus(undefined, { ...plain, paused: true })).toEqual({ kind: "skipped" });
    expect(todayStatus(undefined, { ...plain, skip: true })).toEqual({ kind: "skipped" });
    expect(todayStatus(undefined, { ...plain, closed: "holiday" })).toEqual({ kind: "skipped" });
    expect(todayStatus(undefined, { ...plain, scheduled: false })).toEqual({ kind: "none" });
    expect(todayStatus(undefined, { ...plain, scheduled: false, paused: true })).toEqual({ kind: "none" });
  });
});

describe("monthToDate", () => {
  const rates = [rate(3000)];
  it("prices delivered days up to today with this vendor's rates, rounded once to the rupee", () => {
    const docs = [
      del("A", "2026-12-01", "delivered"),
      del("A", "2026-12-02", "delivered", 2),
      del("A", "2026-12-03", "skipped"),
      del("A", "2026-12-04", "notDelivered"),
      del("A", "2026-12-23", "delivered"), // after today: not yet
      del("A", "2026-11-30", "delivered"), // last month
    ];
    expect(monthToDate("A", docs, [rate(3025)], "2026-12-22")).toEqual({ month: "2026-12", paise: 9100, delivered: 2, skipped: 1, unpriced: false });
    expect(monthToDate("A", docs, rates, "2026-12-22").paise).toBe(9000);
  });
  it("counts a partial day by what was delivered", () => {
    const docs = [{ ...del("A", "2026-12-05", "delivered", 2), lines: [line(2, 1)] }];
    expect(monthToDate("A", docs, rates, "2026-12-22").paise).toBe(3000);
  });
  it("flags days with no rate instead of guessing", () => {
    expect(monthToDate("A", [del("A", "2026-12-05", "delivered")], [], "2026-12-22")).toMatchObject({ paise: 0, delivered: 1, unpriced: true });
  });
  it("ignores another vendor's deliveries even when they are passed in", () => {
    const docs = [del("A", "2026-12-05", "delivered"), del("B", "2026-12-05", "delivered", 5)];
    expect(monthToDate("A", docs, rates, "2026-12-22").paise).toBe(3000);
    expect(monthToDate("B", docs, rates, "2026-12-22").paise).toBe(15000);
  });
});

describe("allVendorsSummary", () => {
  const day = "2026-12-22";
  const docs = [
    del("A", day, "delivered", 1, { markedAt: new Date("2026-12-22T01:12:00Z") }),
    del("A", "2026-12-10", "delivered"),
    del("B", "2026-12-10", "delivered", 1),
  ];
  const vendors = [
    { bid: "A", rates: [rate(3000)], view: plain },
    { bid: "B", rates: [rate(700)], view: plain },
    { bid: "C", rates: [rate(5000)], view: { ...plain, scheduled: false } },
  ];

  it("one row per vendor in the given order, each with its own status and month so far", () => {
    const rows = allVendorsSummary(vendors, docs, day);
    expect(rows.map((r) => r.bid)).toEqual(["A", "B", "C"]);
    expect(rows[0]!.today.kind).toBe("delivered");
    expect(rows[1]!.today.kind).toBe("pending");
    expect(rows[2]!.today.kind).toBe("none");
    expect(rows.map((r) => r.month.paise)).toEqual([6000, 700, 0]);
  });

  it("never combines vendors: no total, and each row's amount uses only that vendor's rates", () => {
    const rows = allVendorsSummary(vendors, docs, day);
    expect(Object.keys(rows)).toEqual(["0", "1", "2"]);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(["bid", "month", "today"]);
    // B's delivery priced at B's rate (700), never A's (3000).
    expect(rows[1]!.month.paise).toBe(700);
  });

  it("a delivery of a vendor the customer is not linked to never shows up", () => {
    const rows = allVendorsSummary(vendors, [...docs, del("X", day, "delivered", 9)], day);
    expect(rows.map((r) => r.bid)).toEqual(["A", "B", "C"]);
    expect(rows.map((r) => r.month.paise)).toEqual([6000, 700, 0]);
  });
});
