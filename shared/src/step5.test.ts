import { describe, expect, it } from "vitest";
import {
  applyEntry,
  applyOrderChange,
  canComplain,
  complaintId,
  creditEntry,
  creditEntryId,
  cutoffAt,
  dayOutcome,
  daysBetween,
  dueFields,
  firstOpenDay,
  holidayId,
  holidayOn,
  isOpenForChanges,
  isScheduledOn,
  isPausedOn,
  pauseLength,
  today,
  withDues,
  MAX_PAUSE_DAYS,
  type Complaint,
  type DeliveryLine,
  type DuesCache,
  type LedgerEntryLike,
  type Schedule,
} from "./index";

const milk: DeliveryLine = { itemId: "milk", itemName: "Milk", unit: "L", packSizeId: "1l", packLabel: "1 L", packs: 1, qty: 1, delivered: null };
const curd: DeliveryLine = { itemId: "curd", itemName: "Curd", unit: "kg", packSizeId: "400", packLabel: "400 g", packs: 1, qty: 0.4, delivered: null };
const notes = { holiday: "Holiday", paused: "Paused by customer", skipped: "Skipped by customer" };
const base = { businessDays: [1, 2, 3, 4, 5, 6, 7], schedule: { kind: "daily" } as Schedule, pauses: [], holidays: [], skip: false, lines: [milk, curd], notes };

describe("schedules", () => {
  const alt: Schedule = { kind: "alternate", anchor: "2026-12-01" };
  it("alternate days: every second day from the anchor, never before it, across month and year ends", () => {
    const days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-31", "2027-01-01", "2027-01-02"];
    expect(days.map((d) => isScheduledOn(alt, d))).toEqual([false, true, false, true, true, false, true]);
  });
  it("alternate days keep their rhythm through a pause or a holiday (the anchor never moves)", () => {
    const pauses = [{ from: "2026-12-04", to: "2026-12-08" }];
    const on = (d: string) => dayOutcome({ ...base, day: d, schedule: alt, pauses }).status;
    expect(["2026-12-03", "2026-12-05", "2026-12-07", "2026-12-09"].map(on)).toEqual(["pending", "skipped", "skipped", "pending"]);
    expect(on("2026-12-08")).toBe("none"); // paused range ends, but 8 Dec is an off day
  });
  it("weekdays: Monday to Friday only, weekend rolls over month end", () => {
    const wd: Schedule = { kind: "weekdays" };
    expect(["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"].map((d) => isScheduledOn(wd, d))).toEqual([true, false, false, true]);
  });
  it("the business's delivery days come first", () => {
    expect(dayOutcome({ ...base, day: "2026-12-27", businessDays: [1, 2, 3, 4, 5, 6] }).status).toBe("none");
  });
});

describe("holidays and out of stock", () => {
  it("a holiday for everyone skips the row and keeps the lines so the day can be restored", () => {
    const o = dayOutcome({ ...base, day: "2026-12-25", holidays: [{ date: "2026-12-25", itemId: null, kind: "holiday" }] });
    expect(o).toMatchObject({ status: "skipped", note: "Holiday" });
    expect(o.lines).toHaveLength(2);
  });
  it("one item on holiday or out of stock leaves the other lines", () => {
    const o = dayOutcome({ ...base, day: "2026-12-25", holidays: [{ date: "2026-12-25", itemId: "curd", kind: "outOfStock" }] });
    expect(o.status).toBe("pending");
    expect(o.lines.map((l) => l.itemId)).toEqual(["milk"]);
  });
  it("all of a customer's items out of stock skips the day with the right note", () => {
    const o = dayOutcome({ ...base, lines: [curd], day: "2026-12-25", holidays: [{ date: "2026-12-25", itemId: "curd", kind: "outOfStock" }] });
    expect(o).toMatchObject({ status: "skipped", note: "Out of stock" });
  });
  it("other days and other items are untouched", () => {
    const h = [{ date: "2026-12-25", itemId: "curd", kind: "holiday" as const }];
    expect(dayOutcome({ ...base, day: "2026-12-26", holidays: h }).lines).toHaveLength(2);
    expect(holidayOn(h, "2026-12-25").itemIds.has("milk")).toBe(false);
  });
  it("a holiday wins over a pause and a skip; a pause wins over a skip", () => {
    const pauses = [{ from: "2026-12-20", to: "2026-12-30" }];
    const holidays = [{ date: "2026-12-25", itemId: null, kind: "holiday" as const }];
    expect(dayOutcome({ ...base, day: "2026-12-25", pauses, holidays, skip: true }).note).toBe("Holiday");
    expect(dayOutcome({ ...base, day: "2026-12-26", pauses, holidays, skip: true }).note).toBe("Paused by customer");
    expect(dayOutcome({ ...base, day: "2026-12-31", skip: true }).note).toBe("Skipped by customer");
  });
  it("ids are deterministic and a range expands day by day, capped", () => {
    expect(holidayId("2026-12-25", null)).toBe("2026-12-25_all");
    expect(holidayId("2026-12-25", "curd")).toBe("2026-12-25_curd");
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(daysBetween("2026-01-01", "2027-12-31")).toHaveLength(31);
  });
});

describe("pauses", () => {
  it("overlapping pauses count each day once as paused", () => {
    const p = [{ from: "2026-12-10", to: "2026-12-15" }, { from: "2026-12-14", to: "2026-12-20" }];
    expect(isPausedOn(p, "2026-12-14")).toBe(true);
    expect(isPausedOn(p, "2026-12-21")).toBe(false);
    const paused = daysBetween("2026-12-01", "2026-12-31").filter((d) => isPausedOn(p, d)).length;
    expect(paused).toBe(11); // 10..20, not 6 + 7
  });
  it("90 days is the longest pause (the rules allow `to - from` of 89 days)", () => {
    expect(pauseLength("2026-12-01", "2027-02-28")).toBe(90);
    expect(pauseLength("2026-12-01", "2027-03-01")).toBe(91);
    expect(MAX_PAUSE_DAYS).toBe(90);
  });
  it("a pause touches the plan only through the day: a changed pack still applies on days after it", () => {
    expect(applyOrderChange([milk], { skip: false, lines: [{ itemId: "milk", packSizeId: "1l", qty: 2 }] }).lines[0]!.packs).toBe(2);
  });
});

describe("IST cutoffs", () => {
  it("21:00 the night before is 15:30 UTC the day before, whatever the device timezone", () => {
    expect(cutoffAt("2026-12-22").toISOString()).toBe("2026-12-21T15:30:00.000Z");
  });
  it("just before and just after the cutoff, across the IST midnight / UTC date change", () => {
    const s = { cutoffMin: 21 * 60, cutoffApplies: "nightBefore" as const };
    expect(isOpenForChanges("2026-12-22", s, new Date("2026-12-21T15:29:59Z"))).toBe(true);
    expect(isOpenForChanges("2026-12-22", s, new Date("2026-12-21T15:30:00Z"))).toBe(false);
    // 22 Dec 01:00 IST is still 21 Dec in UTC, but the IST day is 22 Dec and tomorrow (23rd) is the first open day.
    expect(today(undefined, new Date("2026-12-21T19:30:00Z"))).toBe("2026-12-22");
    expect(firstOpenDay(s, new Date("2026-12-21T19:30:00Z"))).toBe("2026-12-23");
  });
  it("a plan change starting tomorrow is open until the cutoff and not after (same maths as orders)", () => {
    const s = { cutoffMin: 21 * 60, cutoffApplies: "nightBefore" as const };
    expect(firstOpenDay(s, new Date("2026-12-21T05:00:00Z"))).toBe("2026-12-22");
    expect(firstOpenDay(s, new Date("2026-12-21T16:00:00Z"))).toBe("2026-12-23");
  });
});

describe("Not received: credit the day", () => {
  const complaint: Pick<Complaint, "date" | "reason"> = { date: "2026-12-09", reason: "Not delivered" };
  const id = complaintId("2026-12-09", "c1");
  const e = creditEntry(complaint, id, 6000, "Milk 1 L");

  it("is a negative adjustment in the delivery's month with a deterministic id", () => {
    expect(e).toMatchObject({ id: "credit_2026-12-09_c1", type: "adjustment", amountPaise: -6000, period: "2026-12", complaintId: id });
    expect(e.note).toContain("2026-12-09");
    expect(creditEntryId(id)).toBe(e.id);
  });
  it("refuses a zero, negative or huge credit", () => {
    expect(() => creditEntry(complaint, id, 0, "")).toThrow();
    expect(() => creditEntry(complaint, id, -5, "")).toThrow();
    expect(() => creditEntry(complaint, id, 100_000_001, "")).toThrow();
  });
  // Stand-in for the batch: complaint open -> resolved, ledger create-only, dues cache moves in the same step.
  const resolve = (s: { open: boolean; ledger: Map<string, LedgerEntryLike>; dues: DuesCache }, paise: number) => {
    if (!s.open || s.ledger.has(e.id)) return false;
    const entry = creditEntry(complaint, id, paise, "");
    s.ledger.set(entry.id, entry);
    s.dues = applyEntry(s.dues, entry);
    s.open = false;
    return true;
  };
  it("credits once only, even when replayed, and the dues cache equals the ledger", () => {
    const s = { open: true, ledger: new Map<string, LedgerEntryLike>(), dues: applyEntry({ debits: {}, credits: 0 }, { type: "bill", amountPaise: 180000, period: "2026-11" }) };
    expect(resolve(s, 6000)).toBe(true);
    expect(resolve(s, 6000)).toBe(false);
    expect(s.ledger.size).toBe(1);
    expect(dueFields(s.dues).duePaise).toBe(180000 - 6000);
  });
  it("lowers what the customer owes: the credit is taken off the oldest unpaid month, like a payment", () => {
    const entries: LedgerEntryLike[] = [{ type: "bill", amountPaise: 150000, period: "2026-11" }, e];
    const bill = withDues({ month: "2026-12", lines: [], skippedDays: [], unpriced: 0, charges: 90000 }, entries);
    expect(bill.previousTotal).toBe(144000);
    expect(bill.creditApplied).toBe(0);
    expect(bill.total).toBe(144000 + 90000);
  });
  it("customers can complain about the last 31 days, not the future", () => {
    expect(canComplain("2026-12-21", "2026-12-21")).toBe(true);
    expect(canComplain("2026-12-22", "2026-12-21")).toBe(false);
    expect(canComplain("2026-11-21", "2026-12-21")).toBe(true);
    expect(canComplain("2026-11-20", "2026-12-21")).toBe(false);
  });
});
