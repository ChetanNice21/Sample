import { chunks, type Customer, type MonthCharges } from "@doordelee/shared";
import { collection, documentId, getDocs, limit, query, startAfter, where, type QueryDocumentSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";

export const SEND_PAGE = 50;

export type SendRow = {
  /** Customer id. */
  id: string;
  customer: Customer;
  charges: MonthCharges;
  sentAt: Date | null;
};

/**
 * One page of a closed month's stored bills (50 reads) and their customers (50 reads, 30 ids a query), so a bulk
 * send of 200 customers costs about 400 reads once, not a ledger or delivery scan. Sent status is the bill's `sentAt`.
 */
export async function loadSendPage(bid: string, month: string, after?: QueryDocumentSnapshot) {
  const q = query(collection(db, "businesses", bid, "bills"), where("month", "==", month), limit(SEND_PAGE));
  const snap = await getDocs(after ? query(q, startAfter(after)) : q);
  const bills = snap.docs.map((d) => d.data() as MonthCharges & { customerId: string; sentAt?: { toDate?: () => Date } });
  const groups = await Promise.all(chunks(bills.map((b) => b.customerId)).map((g) => getDocs(query(collection(db, "businesses", bid, "customers"), where(documentId(), "in", g)))));
  const customers = new Map(groups.flatMap((g) => g.docs.map((d) => [d.id, d.data() as Customer] as const)));
  const rows: SendRow[] = bills
    .filter((b) => customers.has(b.customerId) && customers.get(b.customerId)!.status !== "removed")
    .map((b) => ({
      id: b.customerId,
      customer: customers.get(b.customerId)!,
      sentAt: b.sentAt?.toDate?.() ?? null,
      charges: { month, lines: b.lines ?? [], skippedDays: b.skippedDays ?? [], unpriced: b.unpriced ?? 0, charges: b.charges ?? 0 },
    }));
  return { rows, last: snap.docs.at(-1), more: snap.size === SEND_PAGE };
}
