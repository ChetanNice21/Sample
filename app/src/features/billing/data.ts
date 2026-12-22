import { billDocId, monthCharges, type Customer, type Delivery, type MonthCharges, type Rate } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { MINUTE, readCache } from "@/lib/cache";
import { db } from "@/lib/firebase";

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);

/**
 * Rate history is small (a few docs per item and pack size), so it is read whole, then cached for 10 minutes
 * (Today, every bill and the dashboard need it). Saving rates drops the cache (setup/data `saveItems`).
 */
export function loadRates(bid: string): Promise<Rate[]> {
  return readCache.get(`rates:${bid}`, 10 * MINUTE, async () => {
    const snap = await getDocs(query(col(bid, "rates"), limit(2000)));
    return snap.docs.map((d) => d.data() as Rate);
  });
}

/** Every day of a month as YYYY-MM-DD, up to and including `until` (usually today). */
export function daysOfMonth(month: string, until: string): string[] {
  const out: string[] = [];
  for (let d = parseISO(`${month}-01`); format(d, "yyyy-MM") === month; d = addDays(d, 1)) {
    const k = format(d, "yyyy-MM-dd");
    if (k > until) break;
    out.push(k);
  }
  return out;
}

export type BillInputs = {
  customer: Customer & { id: string };
  /** The month's charges: from the stored bill doc once the month is closed, otherwise priced from deliveries. */
  charges: MonthCharges;
  stored: boolean;
  /** When the owner marked this stored bill as sent (bill doc `sentAt`), if ever. */
  sentAt?: Date | null;
};

/**
 * Everything one bill needs. Previous dues come from the dues cache on the customer doc (no ledger read).
 * A closed month reads its bill doc (1 read); an open month reads the customer's delivery records by id
 * (`date_customerId`, at most 31 reads, no scan and no index) plus the cached rate history.
 */
export async function loadBillInputs(bid: string, customerId: string, month: string, until: string, closed: boolean): Promise<BillInputs | null> {
  const cust = await getDoc(doc(db, "businesses", bid, "customers", customerId));
  if (!cust.exists() || cust.get("status") === "removed") return null;
  const customer = { id: cust.id, ...(cust.data() as Customer) };
  if (closed) {
    const bill = await getDoc(doc(db, "businesses", bid, "bills", billDocId(customerId, month)));
    if (bill.exists()) {
      const b = bill.data() as MonthCharges;
      return { customer, stored: true, sentAt: (b as { sentAt?: { toDate?: () => Date } }).sentAt?.toDate?.() ?? null, charges: { month, lines: b.lines ?? [], skippedDays: b.skippedDays ?? [], unpriced: b.unpriced ?? 0, charges: b.charges ?? 0 } };
    }
  }
  const [rates, days] = await Promise.all([
    loadRates(bid),
    Promise.all(daysOfMonth(month, until).map((day) => getDoc(doc(db, "businesses", bid, "deliveries", `${day}_${customerId}`)))),
  ]);
  const deliveries = days.filter((s) => s.exists()).map((s) => s.data() as Delivery);
  return { customer, stored: false, charges: monthCharges(month, deliveries, rates) };
}

/** The month before `month` (YYYY-MM). */
export const prevMonth = (month: string) => format(addDays(parseISO(`${month}-01`), -1), "yyyy-MM");

/** Records that a stored bill was sent (bill doc `sentAt`; the rules allow only this field to change). Works offline. */
export function markBillSent(bid: string, customerId: string, month: string) {
  return updateDoc(doc(db, "businesses", bid, "bills", billDocId(customerId, month)), { sentAt: serverTimestamp() });
}
