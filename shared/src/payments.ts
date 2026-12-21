/**
 * UPI payments without a gateway (free plan): the customer pays in their own UPI app (deep link on Android, QR or
 * copied UPI ID elsewhere), then sends a payment claim ("I have paid"). The owner confirms it, which writes one
 * ledger payment entry `pay_{claimId}` and the dues-cache change in the same batch. Customers never write the ledger.
 *
 * Duplicate protection (rules enforce the same):
 * - The claim id is deterministic: `{customerId}_u{UTR}` with a UTR, else `{customerId}_{paidOn}_{amountPaise}`.
 *   A double tap, a retry or an offline replay writes the same doc, which is create-only for the customer, so one
 *   payment can never become two claims.
 * - The ledger entry id is `pay_{claimId}` (create-only), so a claim can be confirmed into the ledger once only,
 *   even from two owner devices or an offline replay: the second batch fails whole, dues included.
 */
import type { Paise } from "./money";

/** A real calendar day as YYYY-MM-DD (the rules check the same pattern). */
const isDay = (s: unknown): s is string => typeof s === "string" && /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);

export type ClaimStatus = "claimed" | "confirmed" | "rejected";

/** businesses/{bid}/paymentClaims/{claimId}: written by the linked customer, decided by the owner. */
export interface PaymentClaim {
  businessId: string;
  customerId: string;
  customerUid: string;
  /** The customer's name as they see it, for the owner's list (the confirm screen reads the real customer doc). */
  customerName: string;
  /** What the customer says they paid. */
  amountPaise: Paise;
  /** UPI transaction reference (12 digits on most apps), upper case, no spaces. */
  utr: string | null;
  /** YYYY-MM-DD the customer paid. */
  paidOn: string;
  note: string | null;
  status: ClaimStatus;
  createdAt?: unknown;
  decidedAt?: unknown;
  decidedBy?: string;
  /** What the owner actually received (may differ from the claim: "Change amount"). */
  confirmedPaise?: Paise;
  ledgerEntryId?: string;
  rejectReason?: string | null;
}

/** ₹10,00,000: a typo guard. The rules use the same cap. */
export const MAX_CLAIM_PAISE = 100_000_000;

/** UPI IDs look like name@bank. */
export const isUpiId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/.test(s);

/** A UTR as typed (spaces, lower case) to the stored form, or null when empty. Invalid input stays invalid. */
export function normalizeUtr(s: string | null | undefined): string | null {
  const v = (s ?? "").replace(/[\s-]/g, "").toUpperCase();
  return v ? v : null;
}
export const isUtr = (s: unknown): s is string => typeof s === "string" && /^[A-Z0-9]{6,35}$/.test(s);

/** The deterministic claim id (see top of file). */
export function claimId(customerId: string, c: { utr: string | null; paidOn: string; amountPaise: Paise }): string {
  return c.utr ? `${customerId}_u${c.utr}` : `${customerId}_${c.paidOn}_${c.amountPaise}`;
}

/** The only ledger id a confirmed claim can have. */
export const payEntryId = (claimIdValue: string) => `pay_${claimIdValue}`;

/** Checks a claim before it is sent. `today` is YYYY-MM-DD. Returns an error message or null. */
export function claimError(c: { amountPaise: number | null; utr: string | null; paidOn: string }, today: string): string | null {
  if (c.amountPaise == null || !Number.isSafeInteger(c.amountPaise) || c.amountPaise <= 0) return "Enter the amount you paid, like 1200";
  if (c.amountPaise > MAX_CLAIM_PAISE) return "That amount looks too large. Check it.";
  if (!isDay(c.paidOn) || c.paidOn > today) return "Pick the day you paid (not in the future)";
  if (c.utr != null && !isUtr(c.utr)) return "The UTR is the 12-digit number in your UPI app (letters and digits only)";
  return null;
}

/** The ledger entry a confirmation writes: a payment credit in the month the money was paid. */
export function claimPaymentEntry(id: string, claim: Pick<PaymentClaim, "paidOn" | "utr">, confirmedPaise: Paise) {
  if (!Number.isSafeInteger(confirmedPaise) || confirmedPaise <= 0 || confirmedPaise > MAX_CLAIM_PAISE) throw new Error("Enter the amount you received");
  return {
    id: payEntryId(id),
    type: "payment" as const,
    amountPaise: -confirmedPaise,
    period: claim.paidOn.slice(0, 7),
    method: "upi" as const,
    paidOn: claim.paidOn,
    refId: id,
    claimId: id,
    note: claim.utr ? `UTR ${claim.utr}` : null,
  };
}

/** Pending claims add up to what the customer has already said they paid but the owner has not confirmed. */
export function pendingClaimsPaise(claims: Iterable<Pick<PaymentClaim, "status" | "amountPaise">>): Paise {
  let n = 0;
  for (const c of claims) if (c.status === "claimed") n += c.amountPaise;
  return n;
}

/** What to pay now: dues minus claims waiting for confirmation, never below zero. */
export const amountToPay = (duePaise: Paise | null | undefined, pendingPaise: Paise) => Math.max(0, (duePaise ?? 0) - pendingPaise);

const rupees = (p: Paise) => (p / 100).toFixed(2);

/**
 * The standard UPI deep link (NPCI linking spec). Android opens the phone's UPI app chooser with the payee, amount
 * and note filled in. iPhone and computers do not handle it reliably, so they get a QR of the same link instead.
 */
export function upiPayUrl(o: { upiId: string; name: string; amountPaise?: Paise | null; note?: string | null }): string {
  const q = [`pa=${encodeURIComponent(o.upiId)}`, `pn=${encodeURIComponent(o.name.slice(0, 50))}`];
  if (o.amountPaise && o.amountPaise > 0) q.push(`am=${rupees(o.amountPaise)}`);
  q.push("cu=INR");
  if (o.note) q.push(`tn=${encodeURIComponent(o.note.slice(0, 50))}`);
  return `upi://pay?${q.join("&")}`;
}

/**
 * The "Pay now" link in a WhatsApp bill: an app page that needs no sign-in and no Firestore read (everything is in the
 * link), showing the UPI deep link, a QR and "Copy UPI ID". `v` lets a signed-in customer go on to "I have paid".
 */
export function payLinkUrl(origin: string, o: { upiId: string; name: string; amountPaise: Paise; businessId?: string }): string {
  const p = new URLSearchParams({ pa: o.upiId, pn: o.name.slice(0, 50) });
  if (o.amountPaise > 0) p.set("am", String(o.amountPaise));
  if (o.businessId) p.set("v", o.businessId);
  return `${origin.replace(/\/$/, "")}/pay?${p.toString()}`;
}

/** Reads a pay link back. Returns null when the UPI ID or amount is not valid (a hand-edited or broken link). */
export function readPayLink(params: URLSearchParams): { upiId: string; name: string; amountPaise: Paise; businessId: string | null } | null {
  const upiId = params.get("pa") ?? "";
  if (!isUpiId(upiId)) return null;
  const name = (params.get("pn") ?? "").trim().slice(0, 50) || upiId;
  const am = params.get("am");
  let amountPaise = 0;
  if (am != null) {
    if (!/^\d{1,9}$/.test(am)) return null;
    amountPaise = Number(am);
    if (amountPaise > MAX_CLAIM_PAISE) return null;
  }
  const v = params.get("v");
  return { upiId, name, amountPaise, businessId: v && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null };
}

/** Android gets the deep link button; iPhone, iPad and computers get the QR and Copy UPI ID. */
export const isAndroid = (userAgent: string) => /Android/i.test(userAgent);
