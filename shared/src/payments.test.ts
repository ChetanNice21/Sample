import { describe, expect, it } from "vitest";
import {
  amountToPay,
  applyEntry,
  billMessage,
  claimError,
  claimId,
  claimPaymentEntry,
  dueFields,
  duesFromLedger,
  isAndroid,
  isUpiId,
  isUtr,
  MAX_CLAIM_PAISE,
  normalizeUtr,
  payEntryId,
  payLinkUrl,
  paymentPreview,
  pendingClaimsPaise,
  readPayLink,
  upiPayUrl,
  withDues,
  type DuesCache,
  type LedgerEntryLike,
  type PaymentClaim,
} from "./index";

/**
 * A tiny stand-in for Firestore plus the rules: ledger entries and claims are docs; a batch is all or nothing; ledger
 * docs are create-only; a claim moves claimed -> confirmed | rejected once; a customer can create a claim (or re-send
 * a rejected one) but never write the ledger. Confirming applies the dues cache exactly as app/billing/ledger.ts does.
 */
class Store {
  ledger = new Map<string, LedgerEntryLike & { claimId?: string }>();
  claims = new Map<string, PaymentClaim>();
  dues: DuesCache = { debits: {}, credits: 0 };

  submit(cid: string, draft: { amountPaise: number; utr: string | null; paidOn: string }): { ok: boolean; id: string } {
    const id = claimId(cid, draft);
    const existing = this.claims.get(id);
    if (existing && existing.status !== "rejected") return { ok: false, id }; // create-only (re-send only after a rejection)
    this.claims.set(id, { businessId: "b1", customerId: cid, customerUid: "u1", customerName: "Patil", note: null, status: "claimed", ...draft });
    return { ok: true, id };
  }

  /** The owner's confirm batch: ledger pay_{id} + claim update + dues increments, all or nothing. */
  confirm(id: string, confirmedPaise?: number): boolean {
    const claim = this.claims.get(id);
    if (!claim || claim.status !== "claimed") return false; // rules: only a claimed claim can be decided
    const e = claimPaymentEntry(id, claim, confirmedPaise ?? claim.amountPaise);
    if (this.ledger.has(e.id)) return false; // ledger is create-only: the whole batch fails
    this.ledger.set(e.id, e);
    this.claims.set(id, { ...claim, status: "confirmed", confirmedPaise: -e.amountPaise, ledgerEntryId: e.id });
    this.dues = applyEntry(this.dues, e);
    return true;
  }

  reject(id: string): boolean {
    const claim = this.claims.get(id);
    if (!claim || claim.status !== "claimed") return false;
    this.claims.set(id, { ...claim, status: "rejected" });
    return true;
  }
}

const opening = (s: Store, period: string, paise: number) => {
  const e = { type: period === "before" ? "openingDue" : "bill", amountPaise: paise, period };
  s.ledger.set(`x_${period}`, e);
  s.dues = applyEntry(s.dues, e);
};

describe("claim ids and checks", () => {
  it("is deterministic: same UTR or same day and amount give the same id", () => {
    expect(claimId("c1", { utr: "412798015623", paidOn: "2026-12-20", amountPaise: 200000 })).toBe("c1_u412798015623");
    expect(claimId("c1", { utr: null, paidOn: "2026-12-20", amountPaise: 200000 })).toBe("c1_2026-12-20_200000");
    expect(claimId("c1", { utr: null, paidOn: "2026-12-20", amountPaise: 200000 })).toBe(claimId("c1", { utr: null, paidOn: "2026-12-20", amountPaise: 200000 }));
    expect(claimId("c2", { utr: null, paidOn: "2026-12-20", amountPaise: 200000 })).not.toBe(claimId("c1", { utr: null, paidOn: "2026-12-20", amountPaise: 200000 }));
    expect(payEntryId("c1_u412798015623")).toBe("pay_c1_u412798015623");
  });
  it("normalizes and checks UTRs and UPI IDs", () => {
    expect(normalizeUtr(" 4127 9801 5623 ")).toBe("412798015623");
    expect(normalizeUtr("abc-123456")).toBe("ABC123456");
    expect(normalizeUtr("  ")).toBeNull();
    expect(isUtr("412798015623")).toBe(true);
    expect(isUtr("12345")).toBe(false);
    expect(isUtr("4127/98")).toBe(false);
    expect(isUpiId("sharmadairy@upi")).toBe(true);
    expect(isUpiId("98200 00001@ybl")).toBe(false);
    expect(isUpiId("noat")).toBe(false);
  });
  it("rejects bad amounts, future days and malformed UTRs", () => {
    const ok = { amountPaise: 200000, utr: null, paidOn: "2026-12-20" };
    expect(claimError(ok, "2026-12-21")).toBeNull();
    expect(claimError({ ...ok, amountPaise: 0 }, "2026-12-21")).toMatch(/amount/);
    expect(claimError({ ...ok, amountPaise: null }, "2026-12-21")).toMatch(/amount/);
    expect(claimError({ ...ok, amountPaise: 10.5 }, "2026-12-21")).toMatch(/amount/);
    expect(claimError({ ...ok, amountPaise: MAX_CLAIM_PAISE + 1 }, "2026-12-21")).toMatch(/large/);
    expect(claimError({ ...ok, paidOn: "2026-12-22" }, "2026-12-21")).toMatch(/future/);
    expect(claimError({ ...ok, paidOn: "2026-13-01" }, "2026-12-21")).toMatch(/day/);
    expect(claimError({ ...ok, utr: "12" }, "2026-12-21")).toMatch(/UTR/);
  });
  it("the ledger entry is a UPI payment credit in the month paid", () => {
    const e = claimPaymentEntry("c1_u412798015623", { paidOn: "2026-11-30", utr: "412798015623" }, 200000);
    expect(e).toMatchObject({ id: "pay_c1_u412798015623", type: "payment", amountPaise: -200000, period: "2026-11", method: "upi", paidOn: "2026-11-30", claimId: "c1_u412798015623" });
    expect(() => claimPaymentEntry("x", { paidOn: "2026-11-30", utr: null }, 0)).toThrow();
    expect(() => claimPaymentEntry("x", { paidOn: "2026-11-30", utr: null }, 1.5)).toThrow();
  });
});

describe("claim -> confirm -> dues", () => {
  it("a confirmed claim reduces dues once, oldest month first", () => {
    const s = new Store();
    opening(s, "2026-10", 120000);
    opening(s, "2026-11", 234000);
    opening(s, "2026-12", 261200);
    const { id } = s.submit("c1", { amountPaise: 200000, utr: "412798015623", paidOn: "2026-12-20" });
    // Not in the ledger or the dues until the owner confirms.
    expect(dueFields(s.dues).duePaise).toBe(615200);
    // The OC_m preview: October cleared, November partly paid, December unchanged.
    expect(paymentPreview(s.dues, 200000)).toEqual({ rows: [{ period: "2026-10", applied: 120000, cleared: true }, { period: "2026-11", applied: 80000, cleared: false }], advance: 0 });
    expect(s.confirm(id)).toBe(true);
    expect(dueFields(s.dues)).toEqual({ duePaise: 415200, dueSince: "2026-11" });
    // The cache equals a rebuild from the ledger (the ledger stays the truth).
    expect(duesFromLedger(s.ledger.values())).toEqual(s.dues);
  });
  it("rejection writes nothing to the ledger and leaves dues alone; a re-send can then be confirmed", () => {
    const s = new Store();
    opening(s, "2026-11", 50000);
    const { id } = s.submit("c1", { amountPaise: 50000, utr: null, paidOn: "2026-12-20" });
    expect(s.reject(id)).toBe(true);
    expect(s.ledger.has(payEntryId(id))).toBe(false);
    expect(dueFields(s.dues).duePaise).toBe(50000);
    expect(s.confirm(id)).toBe(false); // a rejected claim cannot be confirmed
    expect(s.submit("c1", { amountPaise: 50000, utr: null, paidOn: "2026-12-20" }).ok).toBe(true); // re-sent
    expect(s.confirm(id)).toBe(true);
    expect(dueFields(s.dues)).toEqual({ duePaise: 0, dueSince: null });
  });
  it("partial amounts: a smaller claim, or the owner changing the amount, clears only what was received", () => {
    const s = new Store();
    opening(s, "before", 40000);
    opening(s, "2026-11", 234000);
    const a = s.submit("c1", { amountPaise: 100000, utr: null, paidOn: "2026-12-05" });
    expect(s.confirm(a.id)).toBe(true);
    expect(dueFields(s.dues)).toEqual({ duePaise: 174000, dueSince: "2026-11" });
    // Customer says 1,740 but only 1,500 arrived: the owner confirms 1,500.
    const b = s.submit("c1", { amountPaise: 174000, utr: "UTR998877", paidOn: "2026-12-06" });
    expect(s.confirm(b.id, 150000)).toBe(true);
    expect(s.claims.get(b.id)).toMatchObject({ status: "confirmed", confirmedPaise: 150000 });
    expect(dueFields(s.dues)).toEqual({ duePaise: 24000, dueSince: "2026-11" });
    // Paying more than is due leaves an advance (negative dues), which the next bill uses.
    const c = s.submit("c1", { amountPaise: 30000, utr: null, paidOn: "2026-12-07" });
    expect(s.confirm(c.id)).toBe(true);
    expect(dueFields(s.dues)).toEqual({ duePaise: -6000, dueSince: null });
  });
  it("is idempotent: double taps, offline replays and two owner devices never count twice", () => {
    const s = new Store();
    opening(s, "2026-11", 200000);
    const first = s.submit("c1", { amountPaise: 200000, utr: "412798015623", paidOn: "2026-12-20" });
    const replay = s.submit("c1", { amountPaise: 200000, utr: "412798015623", paidOn: "2026-12-20" });
    expect(replay).toEqual({ ok: false, id: first.id });
    expect(s.claims.size).toBe(1);
    expect(s.confirm(first.id)).toBe(true);
    expect(s.confirm(first.id)).toBe(false); // second device / replayed batch
    expect([...s.ledger.keys()].filter((k) => k.startsWith("pay_"))).toEqual([payEntryId(first.id)]);
    expect(dueFields(s.dues).duePaise).toBe(0);
    // A confirmed claim cannot be re-sent to be confirmed again.
    expect(s.submit("c1", { amountPaise: 200000, utr: "412798015623", paidOn: "2026-12-20" }).ok).toBe(false);
  });
  it("pending claims are taken off what to pay now, never below zero", () => {
    const claims = [{ status: "claimed" as const, amountPaise: 50000 }, { status: "rejected" as const, amountPaise: 90000 }, { status: "confirmed" as const, amountPaise: 10000 }];
    expect(pendingClaimsPaise(claims)).toBe(50000);
    expect(amountToPay(80000, 50000)).toBe(30000);
    expect(amountToPay(40000, 50000)).toBe(0);
    expect(amountToPay(-500, 0)).toBe(0);
    expect(amountToPay(undefined, 0)).toBe(0);
  });
});

describe("UPI links", () => {
  it("builds the NPCI deep link with rupees to two decimals", () => {
    expect(upiPayUrl({ upiId: "sharmadairy@upi", name: "Sharma Dairy", amountPaise: 535200, note: "Bill Dec 2026" })).toBe(
      "upi://pay?pa=sharmadairy%40upi&pn=Sharma%20Dairy&am=5352.00&cu=INR&tn=Bill%20Dec%202026",
    );
    expect(upiPayUrl({ upiId: "a@ybl", name: "A & B", amountPaise: 5 })).toBe("upi://pay?pa=a%40ybl&pn=A%20%26%20B&am=0.05&cu=INR");
    expect(upiPayUrl({ upiId: "a@ybl", name: "A", amountPaise: 0 })).toBe("upi://pay?pa=a%40ybl&pn=A&cu=INR");
  });
  it("pay links round-trip and refuse broken or hand-edited values", () => {
    const url = payLinkUrl("https://doordelee.web.app/", { upiId: "sharmadairy@upi", name: "Sharma Dairy", amountPaise: 535200, businessId: "b1" });
    expect(url).toBe("https://doordelee.web.app/pay?pa=sharmadairy%40upi&pn=Sharma+Dairy&am=535200&v=b1");
    const back = readPayLink(new URL(url).searchParams);
    expect(back).toEqual({ upiId: "sharmadairy@upi", name: "Sharma Dairy", amountPaise: 535200, businessId: "b1" });
    expect(readPayLink(new URLSearchParams("pa=bad&am=100"))).toBeNull();
    expect(readPayLink(new URLSearchParams("pa=ab@ybl&am=12.5"))).toBeNull();
    expect(readPayLink(new URLSearchParams("pa=ab@ybl&am=-1"))).toBeNull();
    expect(readPayLink(new URLSearchParams(`pa=ab@ybl&am=${MAX_CLAIM_PAISE + 1}`))).toBeNull();
    expect(readPayLink(new URLSearchParams("pa=ab@ybl&v=../x"))).toEqual({ upiId: "ab@ybl", name: "ab@ybl", amountPaise: 0, businessId: null });
  });
  it("only Android gets the deep link", () => {
    expect(isAndroid("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe(true);
    expect(isAndroid("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(false);
    expect(isAndroid("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)")).toBe(false);
  });
  it("the WhatsApp bill carries the pay link and the UPI ID", () => {
    const bill = withDues({ month: "2026-12", lines: [], skippedDays: [], unpriced: 0, charges: 0 }, [{ type: "bill", amountPaise: 50000, period: "2026-11" }]);
    const text = billMessage({ businessName: "Sharma Dairy", appName: "DoorDelee", customerName: "Patil", address: "", bill, upiId: "sharmadairy@upi", payUrl: "https://x.app/pay?pa=sharmadairy%40upi" });
    expect(text).toContain("Pay now: https://x.app/pay?pa=sharmadairy%40upi\nUPI ID: sharmadairy@upi");
    const plain = billMessage({ businessName: "S", appName: "D", customerName: "P", address: "", bill });
    expect(plain).not.toContain("Pay now");
  });
});
