import { describe, expect, it } from "vitest";
import { billLineText, billMessage, formatPaise, type Bill, periodLabel, billWords } from "./index";

const bill: Bill = {
  month: "2026-12",
  lines: [{ name: "Milk", packLabel: "1 L", extra: false, packs: 29, days: 29, rate: 7800, amount: 226200 }],
  skippedDays: [14, 15],
  unpriced: 0,
  charges: 226200,
  otherCharges: 0,
  previous: [{ period: "2026-11", billed: 200000, paid: 50000, due: 150000 }],
  previousTotal: 150000,
  creditApplied: 0,
  total: 376200,
};
const base = { businessName: "Sharma Dairy", appName: "DoorDelee", customerName: "Patil", address: "A-302", bill, upiId: "s@upi", payUrl: "https://x/pay" };

describe("bill text in each language", () => {
  it("English is unchanged and the default", () => {
    const t = billMessage(base);
    expect(t).toContain("Sharma Dairy – Bill for December 2026");
    expect(t).toContain("Total payable:");
    expect(billMessage({ ...base, lang: "zz" })).toBe(t);
  });
  it("Hindi and Marathi translate every label, keep ₹ and Latin digits", () => {
    for (const lang of ["hi", "mr"] as const) {
      const t = billMessage({ ...base, lang });
      expect(t).toContain(periodLabel("2026-12", true, lang));
      expect(t).not.toContain("Total payable");
      expect(t).not.toContain("Sent with");
      expect(t).toContain(`${billWords(lang).totalPayable}: ${formatPaise(bill.total)}`);
      expect(t).toMatch(/₹[\d,]+/);
      expect(t).toContain("https://x/pay");
    }
    expect(billMessage({ ...base, lang: "hi" })).toContain("दिसंबर 2026");
    expect(billMessage({ ...base, lang: "mr" })).toContain("डिसेंबर 2026");
  });
  it("line text keeps the ' = ' split the PDF and bill screens rely on", () => {
    for (const lang of ["en", "hi", "mr"]) expect(billLineText(bill.lines[0]!, lang).split(" = ")).toHaveLength(2);
  });
  it("plural words: English one/other; hi and mr have the same word for both", () => {
    expect(billWords("en").days(1)).toBe("1 day");
    expect(billWords("en").days(29)).toBe("29 days");
    expect(billWords("hi").days(29)).toBe("29 दिन");
    expect(billWords("mr").days(1)).toBe("1 दिवस");
  });
  it("money formatting is the same in every language (lakh grouping, paise only when needed)", () => {
    expect(formatPaise(12500000)).toBe("₹1,25,000");
    expect(formatPaise(7850)).toBe("₹78.5");
  });
  it("earlier dues label is translated", () => {
    expect(periodLabel("before", true, "hi")).toBe("पिछला बकाया");
    expect(periodLabel("before", true, "mr")).toBe("मागील थकबाकी");
  });
});
