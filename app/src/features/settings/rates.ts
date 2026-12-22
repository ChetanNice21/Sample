import { lastDayOf, type Rate } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { track } from "@/features/setup/data";
import { readCache } from "@/lib/cache";
import { db } from "@/lib/firebase";

/**
 * Rate changes are new rate docs (create-only, so the history is kept and old deliveries keep their price).
 * A rate starts on the date the owner picks; a day-specific rate (weekdays) wins over the normal rate on those days.
 */
export type RateDraft = { itemId: string; packSizeId: string; amount: number; effectiveFrom: string; weekdays?: number[] | null; cleared?: boolean };

export function saveRate(bid: string, r: RateDraft) {
  if (!Number.isSafeInteger(r.amount) || r.amount < 0) throw new Error("Rate must be whole paise");
  const data: Omit<Rate, "createdAt"> & { createdAt: unknown } = {
    businessId: bid,
    itemId: r.itemId,
    packSizeId: r.packSizeId,
    effectiveFrom: r.effectiveFrom,
    amount: r.cleared ? 0 : r.amount,
    ...(r.weekdays?.length ? { weekdays: [...r.weekdays].sort() } : {}),
    ...(r.cleared ? { cleared: true } : {}),
    createdAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "businesses", bid, "rates")), data);
  track(batch.commit());
  readCache.drop(`rates:${bid}`);
}

/**
 * The earliest day a new rate may start: the day after the last closed month (closed bills are stored and would not
 * change, so an earlier start would make them disagree with the rate history).
 */
export function earliestRateDay(closedThrough: string | null): string | undefined {
  return closedThrough ? format(addDays(parseISO(lastDayOf(closedThrough)), 1), "yyyy-MM-dd") : undefined;
}
