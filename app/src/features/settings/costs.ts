import type { ItemCost } from "@doordelee/shared";
import { collection, doc, getDocs, limit, query, serverTimestamp, writeBatch } from "firebase/firestore";
import { track } from "@/features/setup/data";
import { MINUTE, readCache } from "@/lib/cache";
import { db } from "@/lib/firebase";

/**
 * Optional purchase costs (S4), one small doc per item at businesses/{bid}/itemCosts/{itemId}. Owner-only: rules keep
 * them from staff and customers. Read once per session (cached 10 minutes, a few docs); a save drops the cache.
 */
export function loadCosts(bid: string): Promise<ItemCost[]> {
  return readCache.get(`itemCosts:${bid}`, 10 * MINUTE, async () => {
    const snap = await getDocs(query(collection(db, "businesses", bid, "itemCosts"), limit(200)));
    return snap.docs.map((d) => d.data() as ItemCost);
  });
}

/** Save changed costs in one batch; a `null` amount removes that item's cost. */
export function saveCosts(bid: string, changes: { itemId: string; per: "unit" | "pack"; amount: number | null; packSizeId?: string | null }[]) {
  if (!changes.length) return;
  const batch = writeBatch(db);
  for (const c of changes) {
    const ref = doc(db, "businesses", bid, "itemCosts", c.itemId);
    if (c.amount == null) batch.delete(ref);
    else {
      if (!Number.isSafeInteger(c.amount) || c.amount <= 0) throw new Error("Cost must be whole paise");
      batch.set(ref, { businessId: bid, itemId: c.itemId, per: c.per, amount: c.amount, ...(c.per === "pack" ? { packSizeId: c.packSizeId ?? null } : {}), updatedAt: serverTimestamp() });
    }
  }
  track(batch.commit());
  readCache.drop(`itemCosts:${bid}`);
}
