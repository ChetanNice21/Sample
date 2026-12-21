import { formatPaise, roundToRupee, type Paise } from "./money";
import type { Delivery } from "./model";
import { formatQty } from "./qty";
import { rateOn } from "./rates";

type RateLike = { itemId: string; packSizeId: string; effectiveFrom: string; amount: number };
type BillDelivery = Pick<Delivery, "date" | "status" | "lines" | "extras">;

/** The parts of a ledger entry a bill needs. Debits are positive, credits (payments) negative. */
export interface LedgerEntryLike {
  type: string;
  amountPaise: number;
  /** YYYY-MM, or "before" for dues from before the app. */
  period?: string | null;
}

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

export interface DueRow {
  period: string;
  billed: Paise;
  paid: Paise;
  due: Paise;
}

export interface Bill {
  month: string;
  lines: BillLine[];
  /** Day numbers of skipped days, for example [14, 15]. */
  skippedDays: number[];
  /** Delivered lines or extras that had no rate on their day (left out of the charges). */
  unpriced: number;
  /** This month's charges, rounded to the rupee. */
  charges: Paise;
  /** Unpaid periods before this month, oldest first, after payments are applied oldest first. */
  previous: DueRow[];
  previousTotal: Paise;
  /** Payments left over after the earlier dues, taken off this month's charges. */
  creditApplied: Paise;
  total: Paise;
}

const periodRank = (p: string) => (p === "before" ? "0000-00" : p);

/**
 * Oldest-first allocation: positive entries (opening dues, bills, adjustments) before `month` are debits by period,
 * every negative entry is a credit. A bill entry for `month` itself is ignored, because the month is computed here.
 */
export function allocateDues(entries: LedgerEntryLike[], month: string): { rows: DueRow[]; leftoverCredit: Paise } {
  const billed = new Map<string, number>();
  let credit = 0;
  for (const e of entries) {
    if (e.amountPaise < 0) credit += -e.amountPaise;
    else if (e.amountPaise > 0) {
      const p = e.period || "before";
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

/**
 * One customer's bill for one month, from their delivery records and the ledger. Each delivery is priced with the
 * rate in force on its own date, so a mid-month price change shows as two lines. Skipped and not-delivered days cost nothing.
 */
export function buildBill(input: { month: string; deliveries: BillDelivery[]; rates: RateLike[]; ledger: LedgerEntryLike[] }): Bill {
  const { month, rates } = input;
  const groups = new Map<string, BillLine>();
  const skipped: number[] = [];
  let unpriced = 0;
  const add = (day: string, extra: boolean, l: { itemId: string; itemName: string; packSizeId: string; packLabel: string; packs: number }, packs: number, seen: Set<string>) => {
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
  const ordered = input.deliveries.filter((d) => d.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  for (const d of ordered) {
    if (d.status === "skipped") skipped.push(Number(d.date.slice(8)));
    if (d.status !== "delivered") continue;
    const seen = new Set<string>();
    for (const l of d.lines) {
      const perPack = l.packs > 0 ? l.qty / l.packs : 1;
      add(d.date, false, l, (l.delivered ?? l.qty) / perPack, seen);
    }
    for (const e of d.extras ?? []) add(d.date, true, e, e.packs, seen);
  }
  const lines = [...groups.values()];
  const charges = roundToRupee(Math.round(lines.reduce((n, l) => n + l.amount, 0)));
  const { rows, leftoverCredit } = allocateDues(input.ledger, month);
  const previousTotal = rows.reduce((n, r) => n + r.due, 0);
  const creditApplied = Math.min(leftoverCredit, charges);
  return { month, lines, skippedDays: skipped, unpriced, charges, previous: rows, previousTotal, creditApplied, total: previousTotal + charges - creditApplied };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12" -> "December 2026"; "before" -> "Earlier dues". */
export function periodLabel(p: string, long = true): string {
  if (!/^\d{4}-\d{2}$/.test(p)) return "Earlier dues";
  const m = Number(p.slice(5)) - 1;
  return `${(long ? MONTHS_LONG : MONTHS)[m]} ${p.slice(0, 4)}`;
}

const packsText = (n: number) => formatQty(Math.round(n * 100) / 100);

/** One bill line as text: "Milk (1 L) × 29 days @ ₹78 = ₹2,262". */
export function billLineText(l: BillLine): string {
  const amount = formatPaise(Math.round(l.amount / 100) * 100);
  const what = `${l.extra ? "Extra " : ""}${l.name} (${l.packLabel})`;
  if (l.days === 1 && l.packs === 1) return `${what} × 1 = ${amount}`;
  const days = `${l.days} day${l.days === 1 ? "" : "s"}`;
  const count = l.packs === l.days ? days : `${packsText(l.packs)} packs in ${days}`;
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
}): string {
  const { bill } = o;
  const label = periodLabel(bill.month);
  const out: string[] = [`${o.businessName} – Bill for ${label}`, `Customer: ${o.customerName}${o.address ? `, ${o.address}` : ""}`, "", "This month"];
  if (bill.lines.length === 0) out.push("No deliveries this month");
  for (const l of bill.lines) out.push(billLineText(l));
  if (bill.skippedDays.length) out.push(`Skipped: ${bill.skippedDays.length} day${bill.skippedDays.length === 1 ? "" : "s"} (${bill.skippedDays.join(", ")} ${MONTHS[Number(bill.month.slice(5)) - 1]})`);
  out.push(`${MONTHS_LONG[Number(bill.month.slice(5)) - 1]} total: ${formatPaise(bill.charges)}`);
  if (bill.previous.length) {
    out.push("", "Previous unpaid dues");
    for (const r of bill.previous) out.push(`${periodLabel(r.period, false)}: ${formatPaise(r.due)}${r.paid > 0 ? ` (${formatPaise(r.billed)} − ${formatPaise(r.paid)} paid)` : ""}`);
    out.push(`Dues total: ${formatPaise(bill.previousTotal)}`);
  }
  if (bill.creditApplied > 0) out.push("", `Payments applied: −${formatPaise(bill.creditApplied)}`);
  out.push("", `Total payable: ${formatPaise(bill.total)}`);
  if (o.upiId) out.push("", `UPI ID: ${o.upiId}`);
  out.push(`Sent with ${o.appName}`);
  return out.join("\n");
}
