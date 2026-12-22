import {
  DEFAULT_CUTOFF,
  type Complaint,
  type CustomerLink,
  type Delivery,
  type Holiday,
  type Item,
  type OneTimeOrder,
  type OrderChange,
  type Pause,
  type Plan,
  type PlanLine,
  type Rate,
  orderLinks,
  pauseId,
} from "@doordelee/shared";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/firebase";
import type { VendorData } from "./context";

type Raw = Partial<Pick<VendorData, "profile" | "items" | "rates" | "plans" | "changes" | "pauses" | "holidays">>;
const KEYS = ["profile", "items", "rates", "plans", "changes", "pauses", "holidays"] as const;

/**
 * Live data for each linked vendor, from the vendor's own paths only. Plans, changes and pauses are queried
 * with customerUid == me, so every query matches the rules. A failed read (offline with nothing cached, or
 * a vendor that unlinked) counts as empty instead of loading forever.
 */
export function useVendors(linksIn: CustomerLink[], uid: string): VendorData[] {
  const [raw, setRaw] = useState<Record<string, Raw>>({});
  // Oldest link first, so a vendor keeps its colour and place when the customer joins another.
  const links = useMemo(() => orderLinks(linksIn), [linksIn]);
  const key = links.map((l) => l.businessId).join(",");

  useEffect(() => {
    // Fixed when the listeners start (the app is reopened daily); IST like the rest of the customer app.
    const from = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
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
        // Only upcoming days (a handful of docs): so the calendar and tomorrow's card know about holidays.
        list<Holiday>("holidays", query(base("holidays"), where("date", ">=", from))),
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
      holidays: r.holidays ?? [],
    } as VendorData;
  });
}

export type DeliveryDoc = Delivery & { id: string };

/** The customer's deliveries between two days, all vendors, grouped by vendor id. One collection-group query on customerUid. */
export function useMonthDeliveries(uid: string, from: string, to: string): { byVendor: Record<string, DeliveryDoc[]>; ready: boolean } {
  const [state, setState] = useState<{ k: string; data: Record<string, DeliveryDoc[]> } | null>(null);
  const k = `${uid}|${from}|${to}`;
  useEffect(() => {
    // Newest first, exactly like the composite index in firestore.indexes.json (customerUid Asc, date Desc), so the
    // query never needs a second index; the rows are put back in date order below.
    const q = query(collectionGroup(db, "deliveries"), where("customerUid", "==", uid), where("date", ">=", from), where("date", "<=", to), orderBy("date", "desc"));
    return onSnapshot(
      q,
      (snap) => {
        const data: Record<string, DeliveryDoc[]> = {};
        [...snap.docs].reverse().forEach((d) => {
          const x = { id: d.id, ...(d.data() as Delivery) };
          // Grouped by the vendor the doc lives under; a doc whose businessId disagrees is never shown.
          const bid = d.ref.parent.parent?.id;
          if (!bid || x.businessId !== bid) return;
          (data[bid] ??= []).push(x);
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

/**
 * One pause with one vendor (C3). "Pause all vendors" calls this once per vendor, so each vendor gets its own pause,
 * checked by that vendor's rules (link, cutoff, 90 days). The id is `{customerId}_{from}_{to}`: a retry never doubles it.
 */
export function createPause(v: VendorData, uid: string, from: string, to: string): Promise<void> {
  return setDoc(doc(db, "businesses", v.bid, "pauses", pauseId(v.customerId, from, to)), {
    businessId: v.bid, customerId: v.customerId, customerUid: uid, from, to, by: "customer", createdAt: serverTimestamp(),
  });
}

export const cancelPause = (bid: string, id: string) => deleteDoc(doc(db, "businesses", bid, "pauses", id));

/**
 * The customer's own plan change (C4): a plan doc `{customerId}_{from}` that starts on `from`, with the same schedule as
 * the plan in force. The rules accept it only before the cutoff of `from`, so it goes through the same IST cutoff as
 * a change to tomorrow's order, and the owner's sheet picks it up when it is built or reconciled. Earlier plans stay as history.
 */
export function savePlanChange(v: VendorData, uid: string, from: string, current: Plan, lines: PlanLine[]): Promise<void> {
  const ref = doc(db, "businesses", v.bid, "plans", `${v.customerId}_${from}`);
  return setDoc(ref, { businessId: v.bid, customerId: v.customerId, customerUid: uid, effectiveFrom: from, schedule: current.schedule, items: lines, by: "customer" });
}

export { sendOrQueue } from "@/lib/offline-write";

/** Takes back a plan change that has not started yet (before its cutoff). */
export const cancelPlanChange = (bid: string, id: string) => deleteDoc(doc(db, "businesses", bid, "plans", id));

/** One-time order for a day, written before that day's cutoff. The id is deterministic: ordering again changes the packs. */
export function placeOneTimeOrder(v: VendorData, uid: string, o: { date: string; itemId: string; packSizeId: string; packs: number }): Promise<void> {
  const order: Omit<OneTimeOrder, "createdAt"> = { businessId: v.bid, date: o.date, customerId: v.customerId, customerUid: uid, itemId: o.itemId, packSizeId: o.packSizeId, packs: o.packs };
  return setDoc(doc(db, "businesses", v.bid, "oneTimeOrders", `${o.date}_${v.customerId}_${o.itemId}_${o.packSizeId}`), { ...order, createdAt: serverTimestamp() });
}

export const cancelOneTimeOrder = (bid: string, id: string) => deleteDoc(doc(db, "businesses", bid, "oneTimeOrders", id));

/** The customer's upcoming one-time orders with this vendor (only while the order screen is open). */
export function useOneTimeOrders(bid: string, uid: string, from: string): (OneTimeOrder & { id: string })[] {
  const [rows, setRows] = useState<(OneTimeOrder & { id: string })[]>([]);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "businesses", bid, "oneTimeOrders"), where("customerUid", "==", uid)),
        (snap) => setRows(snap.docs.map((d) => ({ ...(d.data() as OneTimeOrder), id: d.id })).filter((o) => o.date >= from).sort((a, b) => a.date.localeCompare(b.date))),
        () => setRows([]),
      ),
    [bid, uid, from],
  );
  return rows;
}

/** "Not received": one complaint per day (create-only), sent to that vendor only. */
export function sendComplaint(v: VendorData, uid: string, name: string, c: { date: string; reason: Complaint["reason"]; note: string }): Promise<void> {
  const id = `${c.date}_${v.customerId}`;
  return setDoc(doc(db, "businesses", v.bid, "complaints", id), {
    businessId: v.bid, customerId: v.customerId, customerUid: uid, customerName: name.slice(0, 80), date: c.date, reason: c.reason, note: c.note.trim() || null, status: "open", createdAt: serverTimestamp(),
  });
}

/** The complaint already sent for a day, if any (one read, on the complaint screen only). */
export async function loadComplaint(bid: string, customerId: string, date: string): Promise<(Complaint & { id: string }) | null> {
  const s = await getDoc(doc(db, "businesses", bid, "complaints", `${date}_${customerId}`));
  return s.exists() ? { ...(s.data() as Complaint), id: s.id } : null;
}
