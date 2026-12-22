import { allocateDues, type DueRow, type LedgerEntryLike } from "./ledger";
import { formatPaise, roundToRupee, type Paise } from "./money";
import type { Delivery } from "./model";
import { billWords } from "./lang";
import { formatQty } from "./qty";
import { deliveredPacks, rateOn, type RateLike } from "./rates";

type BillDelivery = Pick<Delivery, "date" | "status" | "lines" | "extras">;

export interface BillLine {
  name: string;
  packLabel: string;
  extra: boolean;
  /** Packs delivered in the month, and on how many days. */
  packs: number;
  days: number;
  rate: Paise;
  /** Unrounded paise; only the month total is rounded. */
  amount: number;
}

/** One month's charges for one customer. Stored as the bill doc when the month is closed (it never changes after). */
export interface MonthCharges {
  month: string;
  lines: BillLine[];
  /** Day numbers of skipped days, for example [14, 15]. */
  skippedDays: number[];
  /** Delivered lines or extras that had no rate on their day (left out of the charges). */
  unpriced: number;
  /** This month's charges, rounded to the rupee. */
  charges: Paise;
}

export interface Bill extends MonthCharges {
  /** Extra charges and dues entered in the ledger for this month itself (not the month's bill entry). */
  otherCharges: Paise;
  /** Unpaid periods before this month, oldest first, after payments are applied oldest first. */
  previous: DueRow[];
  previousTotal: Paise;
  /** Payments left over after the earlier dues, taken off this month's charges. */
  creditApplied: Paise;
  total: Paise;
}

/**
 * Rounds a sum of unrounded line amounts to the rupee in one step. Float noise is removed first (at 1/10,000 paise),
 * so a true 150.0 paise that adds up to 149.99999 still rounds to ₹2, and 149.5 paise is never rounded twice.
 */
export function roundCharges(amounts: Iterable<number>): Paise {
  let sum = 0;
  for (const a of amounts) sum += a;
  return roundToRupee(Math.round(sum * 1e4) / 1e4);
}

/**
 * One customer's charges for one month from their delivery records. Each delivery is priced with the rate in force on
 * its own date (day-specific rates first), so a mid-month price change shows as two lines. Skipped and not-delivered
 * days cost nothing.
 */
export function monthCharges(month: string, deliveries: BillDelivery[], rates: RateLike[]): MonthCharges {
  const groups = new Map<string, BillLine>();
  const skipped: number[] = [];
  let unpriced = 0;
  const add = (day: string, extra: boolean, l: { itemId: string; itemName: string; packSizeId: string; packLabel: string }, packs: number, seen: Set<string>) => {
    const rate = rateOn(rates, l.itemId, l.packSizeId, day);
    if (rate == null) {
      unpriced++;
      return;
    }
    const key = `${extra ? "x" : "l"}|${l.itemId}|${l.packSizeId}|${rate}`;
    const g = groups.get(key) ?? { name: l.itemName, packLabel: l.packLabel, extra, packs: 0, days: 0, rate, amount: 0 };
    g.packs += packs;
    g.amount += rate * packs;
    if (!seen.has(key)) {
      g.days++;
      seen.add(key);
    }
    groups.set(key, g);
  };
  const ordered = deliveries.filter((d) => d.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  for (const d of ordered) {
    if (d.status === "skipped") skipped.push(Number(d.date.slice(8)));
    if (d.status !== "delivered") continue;
    const seen = new Set<string>();
    for (const l of d.lines) add(d.date, false, l, deliveredPacks(l), seen);
    for (const e of d.extras ?? []) add(d.date, true, e, e.packs, seen);
  }
  const lines = [...groups.values()];
  return { month, lines, skippedDays: skipped, unpriced, charges: roundCharges(lines.map((l) => l.amount)) };
}

/**
 * Adds the cumulative part to a month's charges: earlier unpaid dues month by month (oldest first, after payments)
 * and any leftover credit taken off this month. `ledger` may be the real entries or the customer's dues cache.
 */
export function withDues(c: MonthCharges, ledger: Iterable<LedgerEntryLike>, opts: { billInLedger?: number } = {}): Bill {
  const entries = [...ledger];
  const { rows, leftoverCredit } = allocateDues(entries, c.month);
  const previousTotal = rows.reduce((n, r) => n + r.due, 0);
  // Debits dated this month are not "previous" dues. Once the month is closed, one of them is the month's own bill
  // entry (equal to the charges shown); the rest (an extra charge, a due entered for this month) are added on top.
  // `billInLedger` says how much of this month's debits is that bill entry; by default it is read from entry types.
  const thisMonth = entries.filter((e) => e.amountPaise > 0 && e.period === c.month);
  const billEntry = opts.billInLedger ?? thisMonth.filter((e) => e.type === "bill").reduce((n, e) => n + e.amountPaise, 0);
  const otherCharges = Math.max(0, thisMonth.reduce((n, e) => n + e.amountPaise, 0) - billEntry);
  const creditApplied = Math.min(leftoverCredit, c.charges + otherCharges);
  return { ...c, otherCharges, previous: rows, previousTotal, creditApplied, total: previousTotal + c.charges + otherCharges - creditApplied };
}

/** One customer's full bill for one month, from their delivery records and the ledger. */
export function buildBill(input: { month: string; deliveries: BillDelivery[]; rates: RateLike[]; ledger: LedgerEntryLike[] }): Bill {
  return withDues(monthCharges(input.month, input.deliveries, input.rates), input.ledger);
}

/** "2026-12" -> "December 2026" ("दिसंबर 2026" in Hindi); "before" -> "Earlier dues". */
export function periodLabel(p: string, long = true, lang?: string | null): string {
  const w = billWords(lang);
  if (!/^\d{4}-\d{2}$/.test(p)) return w.earlierDues;
  const m = Number(p.slice(5)) - 1;
  return `${(long ? w.monthsLong : w.monthsShort)[m]} ${p.slice(0, 4)}`;
}

const packsText = (n: number) => formatQty(Math.round(n * 100) / 100);

/** One bill line as text: "Milk (1 L) × 29 days @ ₹78 = ₹2,262". The " = " is the same in every language. */
export function billLineText(l: BillLine, lang?: string | null): string {
  const w = billWords(lang);
  const amount = formatPaise(Math.round(l.amount / 100) * 100);
  const what = `${l.extra ? w.extra : ""}${l.name} (${l.packLabel})`;
  if (l.days === 1 && l.packs === 1) return `${what} × 1 = ${amount}`;
  const count = l.packs === l.days ? w.days(l.days) : w.packsIn(packsText(l.packs), l.days);
  return `${what} × ${count} @ ${formatPaise(l.rate)} = ${amount}`;
}

/**
 * The WhatsApp text for one vendor's bill. Dues are cumulative, month by month, so the customer sees what is
 * unpaid from earlier months too. Bills of different vendors are never combined.
 */
export function billMessage(o: {
  businessName: string;
  appName: string;
  customerName: string;
  address: string;
  bill: Bill;
  upiId?: string;
  /** "Pay now" link (payLinkUrl): UPI deep link, QR and Copy UPI ID, no sign-in needed. */
  payUrl?: string;
  /** The vendor's language setting ("en", "hi", "mr"); English when missing or unknown. */
  lang?: string | null;
}): string {
  const { bill, lang } = o;
  const w = billWords(lang);
  const mi = Number(bill.month.slice(5)) - 1;
  const out: string[] = [w.billFor(o.businessName, periodLabel(bill.month, true, lang)), `${w.customer}: ${o.customerName}${o.address ? `, ${o.address}` : ""}`, "", w.thisMonth];
  if (bill.lines.length === 0) out.push(w.noDeliveries);
  for (const l of bill.lines) out.push(billLineText(l, lang));
  if (bill.skippedDays.length) out.push(w.skipped(bill.skippedDays.length, bill.skippedDays.join(", "), w.monthsShort[mi] ?? ""));
  out.push(`${w.monthTotal(w.monthsLong[mi] ?? "")}: ${formatPaise(bill.charges)}`);
  if (bill.otherCharges > 0) out.push(`${w.otherChargesMonth}: ${formatPaise(bill.otherCharges)}`);
  if (bill.previous.length) {
    out.push("", w.previousDues);
    for (const r of bill.previous) out.push(`${periodLabel(r.period, false, lang)}: ${formatPaise(r.due)}${r.paid > 0 ? ` ${w.partPaid(formatPaise(r.billed), formatPaise(r.paid))}` : ""}`);
    out.push(`${w.duesTotal}: ${formatPaise(bill.previousTotal)}`);
  }
  if (bill.creditApplied > 0) out.push("", `${w.paymentsApplied}: −${formatPaise(bill.creditApplied)}`);
  out.push("", `${w.totalPayable}: ${formatPaise(bill.total)}`);
  if (o.payUrl || o.upiId) out.push("");
  if (o.payUrl) out.push(`${w.payNow}: ${o.payUrl}`);
  if (o.upiId) out.push(`${w.upiId}: ${o.upiId}`);
  out.push(w.sentWith(o.appName));
  return out.join("\n");
}
