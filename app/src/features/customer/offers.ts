import { latestPlans, offerQueryBound, offerVisible, type AudienceMember, type Customer } from "@doordelee/shared";
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toOfferRow, type OfferRow } from "@/features/offers/data";
import { db } from "@/lib/firebase";
import type { VendorData } from "./context";

/** An offer a customer can see now, with the vendor it came from (vendors are never merged). */
export type CustomerOffer = OfferRow & { bid: string };

const OFFERS_LIMIT = 10;
const HOUR_MS = 3_600_000;

/**
 * The customer's offers: per vendor, the latest 10 that have started (query `startsAt <= now`, which the rules
 * require), filtered here by valid-till, audience (society or plan items) and mute. One listener per vendor while the
 * customer app is open, plus one read of the customer's own doc for their society. The listener restarts once an hour
 * so offers that start while the app stays open appear; a refused query (device clock ahead) retries further back.
 */
export function useCustomerOffers(vendors: VendorData[], uid: string, now: Date, muted: Set<string>): CustomerOffer[] {
  const [raw, setRaw] = useState<Record<string, OfferRow[]>>({});
  const [area, setArea] = useState<Record<string, string | null>>({});
  const key = vendors.map((v) => `${v.bid}:${v.customerId}`).join(",");
  const hour = Math.floor(now.getTime() / HOUR_MS);

  useEffect(() => {
    const unsubs: (() => void)[] = [];
    let live = true;
    for (const v of vendors) {
      getDoc(doc(db, "businesses", v.bid, "customers", v.customerId))
        .then((s) => live && setArea((a) => ({ ...a, [v.bid]: (s.data() as Customer | undefined)?.areaId ?? null })))
        .catch(() => live && setArea((a) => ({ ...a, [v.bid]: null })));
      const listen = (attempt: number) => {
        const bound = offerQueryBound(Date.now(), attempt);
        if (bound == null) return setRaw((r) => ({ ...r, [v.bid]: [] }));
        unsubs.push(
          onSnapshot(
            query(collection(db, "businesses", v.bid, "offers"), where("startsAt", "<=", Timestamp.fromMillis(bound)), orderBy("startsAt", "desc"), limit(OFFERS_LIMIT)),
            (snap) => setRaw((r) => ({ ...r, [v.bid]: snap.docs.map((d) => toOfferRow(d.id, d.data())) })),
            (e: { code?: string }) => {
              if (live && e?.code === "permission-denied") listen(attempt + 1);
              else setRaw((r) => ({ ...r, [v.bid]: [] }));
            },
          ),
        );
      };
      listen(0);
    }
    return () => {
      live = false;
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, uid, hour]);

  return useMemo(() => {
    const day = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
    return vendors.flatMap((v) => {
      const plans = latestPlans(v.plans, day).get(v.customerId);
      const m: AudienceMember = { customerId: v.customerId, areaId: area[v.bid] ?? null, itemIds: (plans?.items ?? []).map((l) => l.itemId) };
      return (raw[v.bid] ?? []).filter((o) => offerVisible(o, m, now, muted.has(v.bid))).map((o) => ({ ...o, bid: v.bid }));
    });
  }, [vendors, raw, area, now, muted]);
}

const read = (k: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null");
  } catch {
    return null;
  }
};

/** Muted vendors, remembered on this device: offers from them are hidden, delivery and bill updates always come through. */
export function useMuted(uid: string): { muted: Set<string>; setMuted: (bid: string, on: boolean) => void } {
  const k = `dd.muted.${uid}`;
  const [list, setList] = useState<string[]>(() => (read(k) as string[] | null) ?? []);
  const setMuted = useCallback(
    (bid: string, on: boolean) =>
      setList((l) => {
        const next = on ? [...new Set([...l, bid])] : l.filter((x) => x !== bid);
        localStorage.setItem(k, JSON.stringify(next));
        return next;
      }),
    [k],
  );
  return { muted: useMemo(() => new Set(list), [list]), setMuted };
}

/** When the customer last opened the notifications list for a vendor (device only: no writes). */
export function useNotificationsSeen(uid: string): { seenAt: Record<string, number>; markSeen: (bid: string) => void } {
  const k = `dd.ntfSeen.${uid}`;
  const [seen, setSeen] = useState<Record<string, number>>(() => (read(k) as Record<string, number> | null) ?? {});
  const markSeen = useCallback(
    (bid: string) =>
      setSeen((s) => {
        const next = { ...s, [bid]: Date.now() };
        localStorage.setItem(k, JSON.stringify(next));
        return next;
      }),
    [k],
  );
  return { seenAt: seen, markSeen };
}

/**
 * "Saw it": one small doc per customer per offer, created once per device (remembered locally so the same offer is not
 * written twice; a second device's attempt is refused by the rules, which is fine). Not awaited: works offline.
 */
export function recordSeen(v: VendorData, uid: string, offerId: string): void {
  const k = `dd.seen.${uid}`;
  const done = (read(k) as string[] | null) ?? [];
  const id = `${v.bid}/${offerId}`;
  if (done.includes(id)) return;
  localStorage.setItem(k, JSON.stringify([...done, id].slice(-200)));
  void setDoc(doc(db, "businesses", v.bid, "offers", offerId, "views", v.customerId), {
    businessId: v.bid, offerId, customerId: v.customerId, customerUid: uid, ordered: false, seenAt: serverTimestamp(),
  }).catch(() => undefined);
}

/** "Ordered": flips the view doc once; if the customer never saw the banner it is created already ordered. */
export async function recordOrdered(v: VendorData, uid: string, offerId: string): Promise<void> {
  const ref = doc(db, "businesses", v.bid, "offers", offerId, "views", v.customerId);
  try {
    await updateDoc(ref, { ordered: true, orderedAt: serverTimestamp() });
  } catch {
    await setDoc(ref, { businessId: v.bid, offerId, customerId: v.customerId, customerUid: uid, ordered: true, seenAt: serverTimestamp(), orderedAt: serverTimestamp() }).catch(() => undefined);
  }
}
