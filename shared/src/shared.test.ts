import { describe, expect, it } from "vitest";
import { dayKey, formatMinutes, formatPaise, parseJoinInput, parsePackQty, parseRupees, roundToRupee, tomorrow } from "./index";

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
