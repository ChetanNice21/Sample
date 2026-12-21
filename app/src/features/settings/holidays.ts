import { daysBetween, holidayId, type Holiday } from "@doordelee/shared";
import { collection, doc, getDocs, limit, orderBy, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import type { OwnerBase } from "@/features/owner/owner-context";
import { buildSheet } from "@/features/today/data";
import { db } from "@/lib/firebase";

export type HolidayRow = Holiday & { id: string };

/** Holidays and out-of-stock marks from `from` on (one read per doc, at most 100, shown on the settings screen only). */
export async function loadHolidays(bid: string, from: string): Promise<HolidayRow[]> {
  const snap = await getDocs(query(collection(db, "businesses", bid, "holidays"), where("date", ">=", from), orderBy("date"), limit(100)));
  return snap.docs.map((d) => ({ ...(d.data() as Holiday), id: d.id }));
}

/**
 * Marks days off (every customer, or one item) or an item out of stock. One doc per day with a deterministic id, so
 * adding the same day twice changes nothing. Waits for the server, so a refused write is seen (not queued blind).
 */
export async function addHolidays(bid: string, p: { from: string; to: string; itemId: string | null; kind: Holiday["kind"]; note?: string }): Promise<string[]> {
  const days = daysBetween(p.from, p.to);
  const batch = writeBatch(db);
  for (const d of days) {
    batch.set(doc(db, "businesses", bid, "holidays", holidayId(d, p.itemId)), { businessId: bid, date: d, itemId: p.itemId, kind: p.kind, note: p.note ?? null, createdAt: serverTimestamp() });
  }
  await batch.commit();
  return days;
}

export async function removeHoliday(bid: string, id: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "businesses", bid, "holidays", id));
  await batch.commit();
}

/**
 * Rows that already exist for these days (today and tomorrow, at most) are brought in line: unmarked rows turn into
 * "Holiday" / "Out of stock" rows or get their lines back; marked rows are never touched. Later days have no rows yet,
 * the sheet reads the holidays when it is built. Reads one day's customers and plans per day, only when it matters.
 */
export async function syncSheets(base: OwnerBase, days: string[], todayKey: string, tomorrowKey: string) {
  const near = days.filter((d) => d >= todayKey && d <= tomorrowKey);
  for (const d of near) await buildSheet(base, d, { reconcile: true });
}
