import { overdueCutoff, type Customer, type DailySummary } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, getAggregateFromServer, getCountFromServer, getDocs, limit, orderBy, query, sum, where, type Query } from "firebase/firestore";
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
  /** Sum of what customers owe (positive balances only), from the dues cached on customer docs. */
  dueTotal: number;
  /** Payments recorded this month. */
  collected: number;
  top: { id: string; name: string; spot: string; paise: number }[];
  /** Customers whose oldest unpaid month is two or more months back. */
  overdue: number;
};

/**
 * Collections and dues without reading the ledger: a `sum` and a `count` aggregation over the cached dues on customer
 * docs (1 read per 1,000 customers each), the 3 biggest dues (≤ 5 reads), and a `sum` of this month's payment
 * entries. About 5 reads instead of up to 2,000. Aggregations need a connection, so each falls back to a plain query
 * (served from the offline cache). Cached for 10 minutes; ledger writes drop it.
 */
export function loadLedgerTotals(bid: string, month: string, spotOf: (c: Customer) => string): Promise<LedgerTotals> {
  return readCache.get(`ledgerTotals:${bid}:${month}`, 10 * MINUTE, () => readLedgerTotals(bid, month, spotOf));
}

async function sumOf(q: Query, field: string): Promise<number> {
  try {
    const agg = await getAggregateFromServer(q, { total: sum(field) });
    return agg.data().total ?? 0;
  } catch {
    const snap = await getDocs(query(q, limit(2000)));
    return snap.docs.reduce((n, d) => n + ((d.get(field) as number) ?? 0), 0);
  }
}

async function countOf(q: Query): Promise<number> {
  try {
    return (await getCountFromServer(q)).data().count;
  } catch {
    return (await getDocs(query(q, limit(2000)))).size;
  }
}

async function readLedgerTotals(bid: string, month: string, spotOf: (c: Customer) => string): Promise<LedgerTotals> {
  const owing = query(col(bid, "customers"), where("duePaise", ">", 0));
  const [dueTotal, top, overdue, paid] = await Promise.all([
    sumOf(owing, "duePaise"),
    getDocs(query(owing, orderBy("duePaise", "desc"), limit(5))),
    countOf(query(col(bid, "customers"), where("dueSince", "<=", overdueCutoff(month)))),
    // Equality on two fields: served by merging the single-field indexes (no composite index needed).
    sumOf(query(col(bid, "ledger"), where("type", "==", "payment"), where("period", "==", month)), "amountPaise"),
  ]);
  return {
    dueTotal,
    collected: -paid,
    overdue,
    top: top.docs
      .filter((d) => d.get("status") !== "removed")
      .slice(0, 3)
      .map((d) => ({ id: d.id, name: d.get("name") as string, spot: spotOf(d.data() as Customer), paise: d.get("duePaise") as number })),
  };
}

/** Counts for "Needs your attention": customers who changed tomorrow's order, and pending join requests. */
export async function loadAttention(bid: string, tomorrow: string): Promise<{ changes: number; joins: number; claims: number; complaints: number }> {
  const [changes, joins, claims, complaints] = await Promise.all([
    getDocs(query(col(bid, "orderChanges"), where("date", "==", tomorrow), limit(100))),
    getDocs(query(col(bid, "joinRequests"), where("status", "==", "pending"), limit(50))),
    // Payment claims waiting for the owner: a count aggregation (1 read per 1000 docs), not the docs.
    getCountFromServer(query(col(bid, "paymentClaims"), where("status", "==", "claimed"))).then((s) => s.data().count).catch(() => 0),
    // Open "Not received" complaints: also a count aggregation.
    getCountFromServer(query(col(bid, "complaints"), where("status", "==", "open"))).then((s) => s.data().count).catch(() => 0),
  ]);
  return { changes: changes.size, joins: joins.size, claims, complaints };
}
