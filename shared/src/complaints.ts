/**
 * "Not received" complaints (C5). The customer sends one for a delivery day; the owner sees it on the attention list
 * and either credits the day or dismisses it. Crediting is a ledger adjustment (a negative, create-only entry) written
 * in the same batch as the complaint's resolution and the customer's dues cache, with deterministic ids, so a double
 * tap, an offline replay or two owner devices can credit a complaint once only.
 */
import { formatPaise, type Paise } from "./money";

export const COMPLAINT_REASONS = ["Not delivered", "Less quantity", "Wrong item", "Other"] as const;
export type ComplaintReason = (typeof COMPLAINT_REASONS)[number];
/** Days after a delivery that a customer can still complain (the rules use the same 31). */
export const COMPLAINT_WINDOW_DAYS = 31;
export const MAX_CREDIT_PAISE = 100_000_000;

export interface Complaint {
  businessId: string;
  customerId: string;
  customerUid: string;
  customerName: string;
  /** The delivery day, YYYY-MM-DD. */
  date: string;
  reason: ComplaintReason;
  note: string | null;
  status: "open" | "resolved";
  resolution?: "credited" | "dismissed";
  creditedPaise?: Paise;
  ledgerEntryId?: string;
  createdAt?: unknown;
  decidedAt?: unknown;
  decidedBy?: string;
}

/** One complaint per customer per day; a second tap is the same doc and is refused by the rules (create-only). */
export const complaintId = (date: string, customerId: string) => `${date}_${customerId}`;
export const creditEntryId = (complaintIdValue: string) => `credit_${complaintIdValue}`;

/** The ledger entry for "credit the day": a negative adjustment in the delivery's month. */
export function creditEntry(c: Pick<Complaint, "date" | "reason">, complaintIdValue: string, paise: Paise, what: string) {
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > MAX_CREDIT_PAISE) throw new Error("Credit must be more than zero");
  return {
    id: creditEntryId(complaintIdValue),
    type: "adjustment" as const,
    amountPaise: -paise,
    period: c.date.slice(0, 7),
    note: `Credit for ${c.date}${what ? `: ${what}` : ""} (${c.reason.toLowerCase()}, ${formatPaise(paise)})`.slice(0, 300),
    complaintId: complaintIdValue,
  };
}

/** Can the customer still complain about `day`? Not before it, and not more than COMPLAINT_WINDOW_DAYS after. */
export function canComplain(day: string, todayKey: string): boolean {
  if (day > todayKey) return false;
  const ms = Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`);
  return ms / 86_400_000 < COMPLAINT_WINDOW_DAYS;
}
