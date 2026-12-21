/**
 * Payment status per customer and the "send bills one by one" queue. Pure maths on the stored dues cache, so lists
 * and filters need no ledger reads.
 */
import { allocateDues, duesEntries, type DuesCache } from "./ledger";

export type PaymentStatus = "paid" | "partial" | "claimed" | "unpaid";

/**
 * - paid: nothing is due (or credit in advance).
 * - claimed: the customer sent "I have paid" and the owner has not decided yet (wins over unpaid and partial).
 * - partial: something is due and the oldest-first allocation has already cleared part of one month.
 * - unpaid: something is due and no part of it was paid.
 */
export function paymentStatus(c: { duePaise?: number | null; dues?: DuesCache | null }, claimPending = false): PaymentStatus {
  const due = c.duePaise ?? 0;
  if (due <= 0) return "paid";
  if (claimPending) return "claimed";
  const { rows } = allocateDues(duesEntries(c.dues), "9999-12");
  return rows.some((r) => r.paid > 0 && r.due > 0) ? "partial" : "unpaid";
}

export interface SendItem {
  id: string;
  sent: boolean;
  skipped: boolean;
  /** Nothing to send (no dues). */
  settled?: boolean;
}

/** The first customer still to send: not sent, not skipped this session, something due. */
export function nextToSend<T extends SendItem>(items: readonly T[]): T | undefined {
  return items.find((i) => !i.sent && !i.skipped && !i.settled);
}

/** "3 of 52 sent" and the percentage, counting only customers who have something to send. */
export function sendProgress(items: readonly SendItem[]): { sent: number; total: number; percent: number } {
  const queue = items.filter((i) => !i.settled || i.sent);
  const sent = queue.filter((i) => i.sent).length;
  return { sent, total: queue.length, percent: queue.length ? Math.round((sent / queue.length) * 100) : 0 };
}
