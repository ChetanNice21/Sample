import { addressKey, chunks, EMPTY_DUES, type Customer, type ImportWrite } from "@doordelee/shared";
import { collection, doc, documentId, getDocs, limit, query, serverTimestamp, startAfter, where, writeBatch, type QueryDocumentSnapshot } from "firebase/firestore";
import { addDueEntries, dropCustomerCache, planDoc } from "./data";
import { dropDuesCaches } from "@/features/billing/ledger";
import { db } from "@/lib/firebase";

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);
const PAGE = 500;
/** Most existing customers read per society for the duplicate check (a safety cap, far above a real society). */
export const EXISTING_CAP = 3000;

/**
 * The address keys of the customers already in the societies named in the file. Reads each of those customers once
 * (one read per customer, 500 per page), never other societies, never other vendors. Removed customers do not count.
 */
export async function loadExistingKeys(bid: string, areaIds: string[]): Promise<{ keys: Set<string>; reads: number; capped: boolean }> {
  const keys = new Set<string>();
  let reads = 0;
  let capped = false;
  for (const areaId of areaIds) {
    let last: QueryDocumentSnapshot | undefined;
    let n = 0;
    for (;;) {
      const base = query(col(bid, "customers"), where("areaId", "==", areaId), limit(PAGE));
      const snap = await getDocs(last ? query(base, startAfter(last)) : base);
      reads += snap.size;
      n += snap.size;
      for (const d of snap.docs) {
        const c = d.data() as Customer;
        if (c.status !== "removed") keys.add(addressKey({ areaId: c.areaId ?? "", wingId: c.wingId, flat: c.flat, houseNo: c.houseNo }));
      }
      last = snap.docs.at(-1);
      if (snap.size < PAGE) break;
      if (n >= EXISTING_CAP) {
        capped = true;
        break;
      }
    }
  }
  return { keys, reads, capped };
}

export type ImportProgress = { done: number; total: number; added: number; skipped: number };
export type ImportResult = ImportProgress & { failedAt?: number; error?: string };

/**
 * Writes the planned batches one after another, each one an atomic commit. Create-only: before each batch the ids are
 * looked up and any that already exist (a previous run, or an edited customer) are skipped, never overwritten; the
 * rules back this up (an existing customer's createdAt never changes, ledger entries are create-only). A stopped
 * run is resumed by choosing the file again: rows already added show as "already a customer" and are left alone.
 * Needs a connection (each commit is awaited so a failure is reported, not queued).
 */
export async function runImport(bid: string, tz: string, batches: ImportWrite[][], onProgress: (p: ImportProgress) => void, signal?: { stop: boolean }): Promise<ImportResult> {
  const total = batches.reduce((n, b) => n + b.length, 0);
  const p: ImportProgress = { done: 0, total, added: 0, skipped: 0 };
  try {
    for (const rows of batches) {
      if (signal?.stop) return { ...p, error: "Stopped. Choose the file again to continue with the rest." };
      let added: number;
      try {
        added = await commitNew(bid, tz, rows);
      } catch (e) {
        // The rules refuse a write over an existing customer (createdAt is set once). That happens when another device
        // or tab added some of these rows after the look-up: look again and add only what is still new, once.
        if ((e as { code?: string })?.code !== "permission-denied") throw e;
        added = await commitNew(bid, tz, rows);
      }
      p.added += added;
      p.skipped += rows.length - added;
      p.done += rows.length;
      onProgress({ ...p });
    }
    return p;
  } catch (e) {
    return { ...p, failedAt: p.done, error: errorText(e) };
  } finally {
    dropCustomerCache(bid);
    dropDuesCaches(bid);
  }
}

/** Looks the batch's ids up and commits the ones not there yet in one atomic batch. Returns how many were added. */
async function commitNew(bid: string, tz: string, rows: ImportWrite[]): Promise<number> {
  const found = new Set<string>();
  for (const ids of chunks(rows.map((r) => r.id))) {
    const snap = await getDocs(query(col(bid, "customers"), where(documentId(), "in", ids)));
    snap.docs.forEach((d) => found.add(d.id));
  }
  const fresh = rows.filter((r) => !found.has(r.id));
  if (!fresh.length) return 0;
  const batch = writeBatch(db);
  for (const r of fresh) {
    const customer: Customer & { createdAt: unknown } = { businessId: bid, ...r.customer, status: "active", source: "import", createdAt: serverTimestamp() };
    batch.set(doc(db, "businesses", bid, "customers", r.id), customer);
    if (r.items.length) {
      const [pid, plan] = planDoc(bid, r.id, tz, r.schedule, r.items);
      batch.set(doc(db, "businesses", bid, "plans", pid), plan);
    }
    if (r.duePaise) {
      // The ordinary ledger code: one create-only openingDue entry (open_{id}_1) and the dues cache in the same batch.
      // The rules refuse rewriting a ledger entry and changing an existing customer's createdAt, so a row that raced
      // in from another device fails the whole batch instead of doubling a due or wiping a dues cache.
      addDueEntries(batch, bid, { id: r.id, dues: EMPTY_DUES }, [{ amountPaise: r.duePaise, period: "before", note: "Imported opening due" }], 1);
    }
  }
  await batch.commit();
  return fresh.length;
}

function errorText(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code === "permission-denied") return "Firestore refused a write. Check that the latest security rules are published, then choose the file again.";
  if (code === "resource-exhausted") return "The free plan's daily write limit is used up. Choose the file again after 1:30 PM.";
  if (!navigator.onLine) return "The connection dropped. Choose the file again to continue.";
  return "Something went wrong. Choose the file again to continue; rows already added are skipped.";
}
