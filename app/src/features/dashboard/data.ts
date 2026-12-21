import type { Customer, DailySummary } from "@doordelee/shared";
import { addDays, format, parseISO } from "date-fns";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { MINUTE, readCache } from "@/lib/cache";
import { db } from "@/lib/firebase";

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);

/** Daily summary docs from `from` to `to` (YYYY-MM-DD). At most 31 docs; never a scan of deliveries. */
export async function loadSummaries(bid: string, from: string, to: string): Promise<DailySummary[]> {
  const snap = await getDocs(query(col(bid, "dailySummaries"), where("date", ">=", from), where("date", "<=", to), orderBy("date"), limit(31)));
  return snap.docs.map((d) => d.data() as DailySummary);
}

export const shiftDay = (day: string, n: number) => format(addDays(parseISO(day), n), "yyyy-MM-dd");

export type LedgerTotals = {
  /** Sum of what customers owe (positive balances only), from the ledger. */
  dueTotal: number;
  /** Payments recorded this month. */
  collected: number;
  top: { id: string; name: string; spot: string; paise: number }[];
  capped: boolean;
};

const CAP = 2000;

/**
 * Collections and dues from the ledger: one capped read (Phase 1), then names for the three biggest dues only.
 * Bills and payments are ledger entries, so a balance is never stored or overwritten.
 * Free plan: this is the heaviest read in the app (up to 2,000 docs), so it is cached for 10 minutes.
 * TODO(Phase 2 Step 2): read the stored per-customer dues totals and a monthly collections summary instead.
 */
export function loadLedgerTotals(bid: string, monthStart: Date, spotOf: (c: Customer) => string): Promise<LedgerTotals> {
  return readCache.get(`ledgerTotals:${bid}:${monthStart.toISOString()}`, 10 * MINUTE, () => readLedgerTotals(bid, monthStart, spotOf));
}

async function readLedgerTotals(bid: string, monthStart: Date, spotOf: (c: Customer) => string): Promise<LedgerTotals> {
  const snap = await getDocs(query(col(bid, "ledger"), limit(CAP)));
  const balances = new Map<string, number>();
  let collected = 0;
  for (const d of snap.docs) {
    const amount = d.get("amountPaise") as number;
    balances.set(d.get("customerId"), (balances.get(d.get("customerId")) ?? 0) + amount);
    const at = (d.get("createdAt") as { toDate?: () => Date } | null)?.toDate?.();
    if (d.get("type") === "payment" && at && at >= monthStart) collected += -amount;
  }
  const owing = [...balances.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top = (
    await Promise.all(
      owing.slice(0, 3).map(async ([id, paise]) => {
        const c = await getDoc(doc(db, "businesses", bid, "customers", id));
        return c.exists() && c.get("status") !== "removed" ? { id, name: c.get("name") as string, spot: spotOf(c.data() as Customer), paise } : null;
      }),
    )
  ).filter((x) => x !== null);
  return { dueTotal: owing.reduce((n, [, v]) => n + v, 0), collected, top, capped: snap.size >= CAP };
}

/** Counts for "Needs your attention": customers who changed tomorrow's order, and pending join requests. */
export async function loadAttention(bid: string, tomorrow: string): Promise<{ changes: number; joins: number }> {
  const [changes, joins] = await Promise.all([
    getDocs(query(col(bid, "orderChanges"), where("date", "==", tomorrow), limit(100))),
    getDocs(query(col(bid, "joinRequests"), where("status", "==", "pending"), limit(50))),
  ]);
  return { changes: changes.size, joins: joins.size };
}
