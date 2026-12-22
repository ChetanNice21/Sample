import type { Delivery } from "@doordelee/shared";
import { collection, onSnapshot, query, where, limit } from "firebase/firestore";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { SyncState } from "@/components/app/SyncIndicator";
import { db } from "@/lib/firebase";
import { noteCreditLocks, noteRowMeta, type DeliveryRow } from "./data";

const CAP = 1000;

/**
 * Live deliveries for one day. Owners listen to the whole day (capped); staff listen once per assigned
 * area, so each query matches the rules. Metadata changes are included to count docs still waiting to sync.
 */
export function useDeliveries(bid: string, date: string, areaIds: string[] | null) {
  const [parts, setParts] = useState<Record<string, DeliveryRow[]>>({});
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [error, setError] = useState(false);
  const key = areaIds ? areaIds.join(",") : "all";

  useEffect(() => {
    const keys = areaIds ?? ["all"];
    const unsubs = keys.map((k) => {
      const base = collection(db, "businesses", bid, "deliveries");
      const q = k === "all" ? query(base, where("date", "==", date), limit(CAP)) : query(base, where("date", "==", date), where("areaId", "==", k), limit(CAP));
      return onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: "estimate" }) as Delivery), pendingSync: d.metadata.hasPendingWrites }));
          noteCreditLocks(rows);
          noteRowMeta(rows);
          setParts((p) => ({ ...p, [k]: rows }));
          setLoaded((l) => ({ ...l, [k]: true }));
        },
        () => setError(true),
      );
    });
    return () => {
      unsubs.forEach((u) => u());
      setParts({});
      setLoaded({});
      setError(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bid, date, key]);

  const rows = useMemo(() => Object.values(parts).flat(), [parts]);
  const ready = (areaIds ?? ["all"]).every((k) => loaded[k]);
  return { rows, ready, error, capped: rows.length >= CAP };
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** "N changes waiting to sync" while writes are queued; "Offline" with no network; otherwise "All synced". */
export function useSyncState(rows: DeliveryRow[]): SyncState {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const pending = rows.filter((r) => r.pendingSync).length;
  if (!online) return { kind: "offline", pending };
  return pending ? { kind: "syncing", pending } : { kind: "synced" };
}
