import { describe, expect, it } from "vitest";
import { dayKey, formatPaise, parseJoinInput, roundToRupee, tomorrow } from "./index";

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
