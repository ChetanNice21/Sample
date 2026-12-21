import type { PaymentClaim } from "@doordelee/shared";
import { collection, limit, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";

export type ClaimRow = PaymentClaim & { id: string };

const ms = (t: unknown) => (t as { toMillis?: () => number } | null)?.toMillis?.() ?? Date.now();
export const claimTime = (c: Pick<PaymentClaim, "createdAt">) => new Date(ms(c.createdAt));

/**
 * The owner's pending claims ("I have paid" waiting for a decision). One live listener, only while the list is on
 * screen, limited to `pageSize` docs ("Show more" raises it). Equality on status only, so no composite index; the
 * page is sorted newest first on the device.
 */
export function usePendingClaims(bid: string, pageSize: number) {
  const [state, setState] = useState<{ key: string; rows: ClaimRow[]; more: boolean; error: boolean } | null>(null);
  const key = `${bid}|${pageSize}`;
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "businesses", bid, "paymentClaims"), where("status", "==", "claimed"), limit(pageSize)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ ...(d.data() as PaymentClaim), id: d.id })).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
          setState({ key, rows, more: snap.size >= pageSize, error: false });
        },
        () => setState({ key, rows: [], more: false, error: true }),
      ),
    [bid, pageSize, key],
  );
  // While "Show more" loads, keep the rows already shown (same business only).
  const s = state?.key.startsWith(`${bid}|`) ? state : null;
  return { rows: s?.rows ?? [], more: s?.more ?? false, ready: state?.key === key, error: s?.error ?? false };
}
