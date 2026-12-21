import { describe, expect, it } from "vitest";
import { applyEntry, EMPTY_DUES, dueFields } from "./ledger";
import { nextToSend, paymentStatus, sendProgress } from "./sending";

const cust = (entries: { amountPaise: number; period?: string }[]) => {
  let d = EMPTY_DUES;
  for (const e of entries) d = applyEntry(d, { type: e.amountPaise > 0 ? "bill" : "payment", ...e });
  return { dues: d, duePaise: dueFields(d).duePaise };
};

describe("paymentStatus", () => {
  it("paid, unpaid, partial", () => {
    expect(paymentStatus(cust([]))).toBe("paid");
    expect(paymentStatus(cust([{ amountPaise: 100000, period: "2026-11" }, { amountPaise: -100000 }]))).toBe("paid");
    expect(paymentStatus(cust([{ amountPaise: 100000, period: "2026-11" }]))).toBe("unpaid");
    expect(paymentStatus(cust([{ amountPaise: 100000, period: "2026-11" }, { amountPaise: -40000 }]))).toBe("partial");
  });
  it("a fully paid old month plus a new bill is unpaid, not partial", () => {
    const c = cust([{ amountPaise: 100000, period: "2026-10" }, { amountPaise: -100000 }, { amountPaise: 50000, period: "2026-11" }]);
    expect(paymentStatus(c)).toBe("unpaid");
  });
  it("a pending claim wins while money is due, but not once paid", () => {
    expect(paymentStatus(cust([{ amountPaise: 50000, period: "2026-11" }]), true)).toBe("claimed");
    expect(paymentStatus(cust([]), true)).toBe("paid");
  });
});

describe("send queue", () => {
  const items = [
    { id: "a", sent: true, skipped: false },
    { id: "b", sent: false, skipped: true },
    { id: "c", sent: false, skipped: false, settled: true },
    { id: "d", sent: false, skipped: false },
  ];
  it("picks the next unsent, unskipped customer with dues", () => expect(nextToSend(items)?.id).toBe("d"));
  it("counts progress without settled customers", () => expect(sendProgress(items)).toEqual({ sent: 1, total: 3, percent: 33 }));
  it("handles an empty queue", () => expect(sendProgress([])).toEqual({ sent: 0, total: 0, percent: 0 }));
});
