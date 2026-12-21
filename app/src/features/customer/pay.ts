import { claimId, type Customer, type Paise, type PaymentClaim } from "@doordelee/shared";
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import type { VendorData } from "./context";

export type MyClaim = PaymentClaim & { id: string };

/**
 * What this customer owes one vendor: the dues cache on their own customer doc (1 read, live only while a pay or bills
 * screen is open). The ledger stays the truth; the owner's screens keep this cache in step with it.
 */
export function useMyDues(v: VendorData) {
  const [state, setState] = useState<{ key: string; duePaise: Paise; name: string | null } | "error" | null>(null);
  const key = `${v.bid}|${v.customerId}`;
  useEffect(
    () =>
      onSnapshot(
        doc(db, "businesses", v.bid, "customers", v.customerId),
        (s) => {
          const c = s.data() as Customer | undefined;
          setState({ key, duePaise: c?.duePaise ?? 0, name: c?.name ?? null });
        },
        () => setState("error"),
      ),
    [v.bid, v.customerId, key],
  );
  if (state === "error") return { ready: true, error: true, duePaise: 0, name: null };
  const s = state?.key === key ? state : null;
  return { ready: !!s, error: false, duePaise: s?.duePaise ?? 0, name: s?.name ?? null };
}

/**
 * The customer's latest 5 claims with this vendor (live), so they see "waiting", "confirmed" or "not received".
 * Needs the composite index paymentClaims (customerUid, createdAt desc); without it the list is just empty.
 */
export function useMyClaims(bid: string, uid: string) {
  const [state, setState] = useState<{ key: string; rows: MyClaim[] } | null>(null);
  const key = `${bid}|${uid}`;
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "businesses", bid, "paymentClaims"), where("customerUid", "==", uid), orderBy("createdAt", "desc"), limit(5)),
        (snap) => setState({ key, rows: snap.docs.map((d) => ({ ...(d.data() as PaymentClaim), id: d.id })) }),
        (e) => {
          console.error(e);
          setState({ key, rows: [] });
        },
      ),
    [bid, uid, key],
  );
  return state?.key === key ? state.rows : [];
}

/**
 * Sends "I have paid". The id is deterministic (shared `claimId`), so a double tap or an offline replay is the same
 * doc and can never become a second claim; the rules refuse a re-send unless the owner rejected the earlier one.
 * Not awaited when offline: it is saved on the phone and sent when back online.
 */
export function sendClaim(v: VendorData, uid: string, customerName: string, d: { amountPaise: Paise; utr: string | null; paidOn: string; note: string | null }): string {
  const id = claimId(v.customerId, d);
  setDoc(doc(db, "businesses", v.bid, "paymentClaims", id), {
    businessId: v.bid,
    customerId: v.customerId,
    customerUid: uid,
    customerName: customerName.slice(0, 80),
    amountPaise: d.amountPaise,
    utr: d.utr,
    paidOn: d.paidOn,
    note: d.note,
    status: "claimed",
    createdAt: serverTimestamp(),
  }).catch((e) => {
    console.error(e);
    toast.error(`${v.name} already has this payment. If it was confirmed, it is in your dues; otherwise it is waiting for them.`);
  });
  return id;
}
