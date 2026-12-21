/**
 * The money ledger: bills, payments, previous dues and adjustments are separate, permanent entries (create-only).
 * Debits are positive paise, credits (payments, discounts) negative. A balance is always derived, never overwritten.
 *
 * `DuesCache` is a compact copy of one customer's ledger kept on the customer doc so lists and the dashboard need no
 * ledger reads: debits summed per period, credits summed. Every ledger write updates it in the same batch with
 * Firestore increments, so it stays exact offline and with two devices. It can always be rebuilt from the ledger.
 */
import type { Paise } from "./money";

export type LedgerType = "bill" | "payment" | "openingDue" | "adjustment" | "reversal";

/** The parts of a ledger entry the maths needs. */
export interface LedgerEntryLike {
  type: string;
  amountPaise: number;
  /** YYYY-MM, or "before" for dues from before the app. For payments: the month the money came in. */
  period?: string | null;
}

export interface DuesCache {
  /** Debits per period ("before" or YYYY-MM), in paise. */
  debits: Record<string, number>;
  /** All credits together, as a positive number of paise. */
  credits: number;
}

export const EMPTY_DUES: DuesCache = { debits: {}, credits: 0 };

export interface DueRow {
  period: string;
  billed: Paise;
  paid: Paise;
  due: Paise;
}

/** "before" sorts before every month. */
export const periodRank = (p: string) => (p === "before" ? "0000-00" : p);
export const isPeriod = (p: unknown): p is string => typeof p === "string" && (p === "before" || /^\d{4}-(0[1-9]|1[0-2])$/.test(p));

/** The month after / before a YYYY-MM month. */
export function nextMonth(m: string): string {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5, 7));
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}
export function prevMonthKey(m: string): string {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5, 7));
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}
/** Last calendar day of a YYYY-MM month, as YYYY-MM-DD. */
export function lastDayOf(m: string): string {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0));
  return `${m}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Oldest-first allocation: positive entries (opening dues, bills, adjustments) before `month` are debits by period,
 * every negative entry is a credit. Debits for `month` itself or later are ignored, because that month is shown as
 * its own charges. Pass "9999-99" to allocate everything.
 */
export function allocateDues(entries: Iterable<LedgerEntryLike>, month: string): { rows: DueRow[]; leftoverCredit: Paise } {
  const billed = new Map<string, number>();
  let credit = 0;
  for (const e of entries) {
    if (e.amountPaise < 0) credit += -e.amountPaise;
    else if (e.amountPaise > 0) {
      const p = isPeriod(e.period) ? e.period : "before";
      if (periodRank(p) >= month) continue;
      billed.set(p, (billed.get(p) ?? 0) + e.amountPaise);
    }
  }
  const rows: DueRow[] = [];
  for (const p of [...billed.keys()].sort((a, b) => periodRank(a).localeCompare(periodRank(b)))) {
    const b = billed.get(p)!;
    const paid = Math.min(credit, b);
    credit -= paid;
    if (b - paid > 0) rows.push({ period: p, billed: b, paid, due: b - paid });
  }
  return { rows, leftoverCredit: credit };
}

/** The cache as entries, so `allocateDues` and bills can use it without reading the ledger. */
export function duesEntries(d: DuesCache | null | undefined): LedgerEntryLike[] {
  if (!d) return [];
  const out: LedgerEntryLike[] = Object.entries(d.debits ?? {}).map(([period, amountPaise]) => ({ type: "debit", period, amountPaise }));
  if (d.credits) out.push({ type: "credit", amountPaise: -d.credits });
  return out;
}

/** How one ledger entry changes the cache: a debit for its period, or a credit. */
export function duesDelta(e: LedgerEntryLike): { period: string; debit: number } | { credit: number } | null {
  if (!Number.isSafeInteger(e.amountPaise) || e.amountPaise === 0) return null;
  if (e.amountPaise < 0) return { credit: -e.amountPaise };
  return { period: isPeriod(e.period) ? e.period : "before", debit: e.amountPaise };
}

export function applyEntry(d: DuesCache | null | undefined, e: LedgerEntryLike): DuesCache {
  const base: DuesCache = { debits: { ...(d?.debits ?? {}) }, credits: d?.credits ?? 0 };
  const delta = duesDelta(e);
  if (!delta) return base;
  if ("credit" in delta) base.credits += delta.credit;
  else base.debits[delta.period] = (base.debits[delta.period] ?? 0) + delta.debit;
  return base;
}

/** Rebuilds the cache from a customer's ledger entries. */
export function duesFromLedger(entries: Iterable<LedgerEntryLike>): DuesCache {
  let d: DuesCache = { debits: {}, credits: 0 };
  for (const e of entries) d = applyEntry(d, e);
  return d;
}

/** The queryable fields stored next to the cache: balance and the oldest unpaid period. */
export function dueFields(d: DuesCache | null | undefined): { duePaise: Paise; dueSince: string | null } {
  const debits = Object.values(d?.debits ?? {}).reduce((n, v) => n + v, 0);
  const { rows } = allocateDues(duesEntries(d), "9999-99");
  return { duePaise: debits - (d?.credits ?? 0), dueSince: rows.length ? periodRank(rows[0]!.period) : null };
}

export function sameDues(a: DuesCache | null | undefined, b: DuesCache | null | undefined): boolean {
  const norm = (d: DuesCache | null | undefined) => {
    const debits = Object.entries(d?.debits ?? {}).filter(([, v]) => v !== 0).sort(([x], [y]) => x.localeCompare(y));
    return JSON.stringify([debits, d?.credits ?? 0]);
  };
  return norm(a) === norm(b);
}

/**
 * "Due for 2+ months": the oldest unpaid period is two or more months before the current one. With December open,
 * an unpaid October (or older) counts; an unpaid November bill alone does not. Compare with `dueSince <= cutoff`.
 */
export function overdueCutoff(currentMonth: string, months = 2): string {
  let m = currentMonth;
  for (let i = 0; i < months; i++) m = prevMonthKey(m);
  return m;
}

/**
 * What a payment would clear, oldest first (for the payment screen): each unpaid period it touches and whether it
 * is now fully paid, plus any advance left over.
 */
export function paymentPreview(d: DuesCache | null | undefined, paise: Paise): { rows: { period: string; applied: Paise; cleared: boolean }[]; advance: Paise } {
  const { rows } = allocateDues(duesEntries(d), "9999-99");
  let left = paise;
  const out: { period: string; applied: Paise; cleared: boolean }[] = [];
  for (const r of rows) {
    if (left <= 0) break;
    const applied = Math.min(left, r.due);
    left -= applied;
    out.push({ period: r.period, applied, cleared: applied === r.due });
  }
  return { rows: out, advance: left };
}

/**
 * Months that still need closing, oldest first: from the month after `closedThrough` (or the business's first month)
 * up to, not including, the current month. Capped so a long-idle business does not start a huge run.
 */
export function monthsToClose(closedThrough: string | null | undefined, firstMonth: string, currentMonth: string, cap = 12): string[] {
  let m = closedThrough ? nextMonth(closedThrough) : firstMonth;
  if (m < firstMonth) m = firstMonth;
  const out: string[] = [];
  while (m < currentMonth && out.length < cap) {
    out.push(m);
    m = nextMonth(m);
  }
  return out;
}

/** Deterministic ledger ids: a retry or an offline replay can never write the same entry twice. */
export const billEntryId = (customerId: string, month: string) => `bill_${customerId}_${month}`;
export const billDocId = (customerId: string, month: string) => `${customerId}_${month}`;

/** Checks an entry before it is written (the rules check the same). Returns an error message or null. */
export function ledgerEntryError(e: { type: LedgerType; amountPaise: number; period?: string | null }): string | null {
  if (!Number.isSafeInteger(e.amountPaise) || e.amountPaise === 0) return "Amount must be whole paise and not zero";
  if (!isPeriod(e.period)) return "Pick a month";
  if (e.type === "payment" && e.amountPaise > 0) return "A payment is a credit (negative)";
  if ((e.type === "bill" || e.type === "openingDue") && e.amountPaise < 0) return "A bill or due is a debit (positive)";
  return null;
}
