import {
  DEFAULT_CUTOFF,
  type CustomerLink,
  type Delivery,
  type Item,
  type OrderChange,
  type Pause,
  type Plan,
  type PlanLine,
  type Rate,
} from "@doordelee/shared";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import type { VendorData } from "./context";

type Raw = Partial<Pick<VendorData, "profile" | "items" | "rates" | "plans" | "changes" | "pauses">>;
const KEYS = ["profile", "items", "rates", "plans", "changes", "pauses"] as const;

/**
 * Live data for each linked vendor, from the vendor's own paths only. Plans, changes and pauses are queried
 * with customerUid == me, so every query matches the rules. A failed read (offline with nothing cached, or
 * a vendor that unlinked) counts as empty instead of loading forever.
 */
export function useVendors(links: CustomerLink[], uid: string): VendorData[] {
  const [raw, setRaw] = useState<Record<string, Raw>>({});
  const key = links.map((l) => l.businessId).join(",");

  useEffect(() => {
    const unsubs: (() => void)[] = [];
    for (const l of links) {
      const b = l.businessId;
      const base = (name: string) => collection(db, "businesses", b, name);
      const put = (k: (typeof KEYS)[number], v: Raw[typeof k]) => setRaw((s) => ({ ...s, [b]: { ...s[b], [k]: v } }));
      const list = <T,>(k: (typeof KEYS)[number], q: ReturnType<typeof query>, withId = false) =>
        onSnapshot(q, (snap) => put(k, snap.docs.map((d) => (withId ? { id: d.id, ...(d.data() as object) } : d.data())) as T[] as never), () => put(k, [] as never));
      unsubs.push(
        onSnapshot(
          doc(db, "businesses", b, "public", "profile"),
          (s) => {
            const d = s.data();
            put("profile", d
              ? {
                  name: (d.name as string) || l.businessName,
                  phone: (d.phone as string) || null,
                  upiId: (d.upiId as string) || null,
                  cutoff: { cutoffMin: (d.cutoffMin as number) ?? DEFAULT_CUTOFF.cutoffMin, cutoffApplies: (d.cutoffApplies as "nightBefore" | "sameDay") ?? DEFAULT_CUTOFF.cutoffApplies },
                  days: (d.days as number[]) ?? [1, 2, 3, 4, 5, 6, 7],
                }
              : null);
          },
          () => put("profile", null),
        ),
        list<Item>("items", query(base("items")), true),
        list<Rate>("rates", query(base("rates"))),
        list<Plan>("plans", query(base("plans"), where("customerUid", "==", uid))),
        list<OrderChange>("changes", query(base("orderChanges"), where("customerUid", "==", uid)), true),
        list<Pause>("pauses", query(base("pauses"), where("customerUid", "==", uid)), true),
      );
    }
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, uid]);

  return links.map((l, index) => {
    const r = raw[l.businessId] ?? {};
    return {
      bid: l.businessId,
      index,
      name: r.profile?.name ?? l.businessName,
      customerId: l.customerId,
      link: l,
      loaded: KEYS.every((k) => k in r),
      profile: r.profile ?? null,
      items: r.items ?? [],
      rates: r.rates ?? [],
      plans: r.plans ?? [],
      changes: r.changes ?? [],
      pauses: r.pauses ?? [],
    } as VendorData;
  });
}

export type DeliveryDoc = Delivery & { id: string };

/** The customer's deliveries between two days, all vendors, grouped by vendor id. One collection-group query on customerUid. */
export function useMonthDeliveries(uid: string, from: string, to: string): { byVendor: Record<string, DeliveryDoc[]>; ready: boolean } {
  const [state, setState] = useState<{ k: string; data: Record<string, DeliveryDoc[]> } | null>(null);
  const k = `${uid}|${from}|${to}`;
  useEffect(() => {
    const q = query(collectionGroup(db, "deliveries"), where("customerUid", "==", uid), where("date", ">=", from), where("date", "<=", to), orderBy("date"));
    return onSnapshot(
      q,
      (snap) => {
        const data: Record<string, DeliveryDoc[]> = {};
        snap.docs.forEach((d) => {
          const x = { id: d.id, ...(d.data() as Delivery) };
          (data[x.businessId] ??= []).push(x);
        });
        setState({ k, data });
      },
      () => setState({ k, data: {} }),
    );
  }, [k, uid, from, to]);
  return { byVendor: state?.k === k ? state.data : {}, ready: state?.k === k };
}

/** Writes tomorrow's change, or removes it when it matches the regular order again. Rejected by the rules after the cutoff. */
export function saveDayChange(v: VendorData, uid: string, date: string, p: { skip: boolean; lines: PlanLine[]; regular: boolean }): Promise<void> {
  const ref = doc(db, "businesses", v.bid, "orderChanges", `${date}_${v.customerId}`);
  const exists = v.changes.some((c) => c.id === ref.id);
  if (p.regular) return exists ? deleteDoc(ref) : Promise.resolve();
  return setDoc(ref, { businessId: v.bid, date, customerId: v.customerId, customerUid: uid, skip: p.skip, lines: p.lines, updatedAt: serverTimestamp() });
}

export function createPause(v: VendorData, uid: string, from: string, to: string): Promise<void> {
  return setDoc(doc(collection(db, "businesses", v.bid, "pauses")), {
    businessId: v.bid, customerId: v.customerId, customerUid: uid, from, to, by: "customer", createdAt: serverTimestamp(),
  });
}

export const cancelPause = (bid: string, id: string) => deleteDoc(doc(db, "businesses", bid, "pauses", id));
