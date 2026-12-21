import type { Customer, Delivery, LedgerEntryLike, Rate } from "@doordelee/shared";
import { addDays, format, parseISO } from "date-fns";
import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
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
  customer: Customer;
  rates: Rate[];
  ledger: LedgerEntryLike[];
  deliveries: Delivery[];
};

/**
 * Everything one bill needs: the customer, the rate history, this customer's ledger and their delivery records
 * for the month. Deliveries are read by id (`date_customerId`), at most 31 reads, so no all-deliveries scan and no index.
 */
export async function loadBillInputs(bid: string, customerId: string, month: string, until: string): Promise<BillInputs | null> {
  const cust = await getDoc(doc(db, "businesses", bid, "customers", customerId));
  if (!cust.exists() || cust.get("status") === "removed") return null;
  const [rates, ledger, days] = await Promise.all([
    loadRates(bid),
    getDocs(query(col(bid, "ledger"), where("customerId", "==", customerId), limit(500))),
    Promise.all(daysOfMonth(month, until).map((day) => getDoc(doc(db, "businesses", bid, "deliveries", `${day}_${customerId}`)))),
  ]);
  return {
    customer: cust.data() as Customer,
    rates,
    ledger: ledger.docs.map((d) => d.data() as LedgerEntryLike),
    deliveries: days.filter((s) => s.exists()).map((s) => s.data() as Delivery),
  };
}

/** The month before `month` (YYYY-MM). */
export const prevMonth = (month: string) => format(addDays(parseISO(`${month}-01`), -1), "yyyy-MM");
