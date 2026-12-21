import { type AudienceMember, type Customer, type Offer, type OfferAudience, type OfferColor, type OfferIcon } from "@doordelee/shared";
import { collection, doc, getCountFromServer, getDocs, limit, orderBy, query, serverTimestamp, setDoc, startAfter, Timestamp, updateDoc, where, deleteDoc, type QueryDocumentSnapshot } from "firebase/firestore";
import { MINUTE, readCache } from "@/lib/cache";
import { db } from "@/lib/firebase";

export type OfferRow = Omit<Offer, "startsAt" | "createdAt"> & { id: string; startsAt: Date };
const col = (bid: string, name: string) => collection(db, "businesses", bid, name);

export function toOfferRow(id: string, d: Record<string, unknown>): OfferRow {
  const at = d.startsAt as { toDate?: () => Date } | undefined;
  return { ...(d as unknown as Offer), id, startsAt: at?.toDate?.() ?? new Date(0) };
}

export const OFFERS_PAGE = 20;

/** One page of the owner's offers, newest start first. Pass the last snapshot to continue. */
export async function loadOwnerOffers(bid: string, after?: QueryDocumentSnapshot) {
  const base = query(col(bid, "offers"), orderBy("startsAt", "desc"), limit(OFFERS_PAGE));
  const snap = await getDocs(after ? query(base, startAfter(after)) : base);
  return { rows: snap.docs.map((d) => toOfferRow(d.id, d.data())), last: snap.docs.at(-1), more: snap.size === OFFERS_PAGE };
}

/** "Saw it" and "ordered" for one offer: two count queries over the small per-customer view docs (no shared counter). */
export async function offerCounts(bid: string, id: string): Promise<{ seen: number; ordered: number }> {
  const views = collection(db, "businesses", bid, "offers", id, "views");
  const [seen, ordered] = await Promise.all([getCountFromServer(views), getCountFromServer(query(views, where("ordered", "==", true)))]);
  return { seen: seen.data().count, ordered: ordered.data().count };
}

export type OfferForm = {
  title: string;
  message: string;
  color: OfferColor;
  icon: OfferIcon;
  itemId: string | null;
  packSizeId: string | null;
  offerText: string;
  validTill: string;
  audience: OfferAudience;
  /** null = send now. */
  startsAt: Date | null;
  reach: number;
};

/**
 * Creates the offer. "Send now" starts it two minutes in the past so a customer's `startsAt <= now` query (which
 * allows for clock drift) shows it at once; a schedule keeps the chosen instant. Works offline (queued by Firestore).
 */
export function createOffer(bid: string, f: OfferForm): string {
  const ref = doc(col(bid, "offers"));
  const startsAt = f.startsAt ?? new Date(Date.now() - 2 * MINUTE);
  void setDoc(ref, {
    businessId: bid,
    title: f.title.trim(),
    message: f.message.trim(),
    color: f.color,
    icon: f.icon,
    itemId: f.itemId,
    packSizeId: f.packSizeId,
    offerText: f.offerText.trim(),
    validTill: f.validTill,
    audience: f.audience,
    startsAt: Timestamp.fromDate(startsAt),
    reach: f.reach,
    createdAt: serverTimestamp(),
  }).catch((e) => console.error("offer", e));
  return ref.id;
}

/** Ends an offer now: valid till yesterday (IST). The doc and its results stay. */
export const endOffer = (bid: string, id: string, yesterday: string) => updateDoc(doc(db, "businesses", bid, "offers", id), { validTill: yesterday });
export const deleteOffer = (bid: string, id: string) => deleteDoc(doc(db, "businesses", bid, "offers", id));

/** A customer as the audience check and the picker need them. */
export interface PickMember extends AudienceMember {
  name: string;
  /** Second line in the picker: society and flat, or the phone. */
  sub: string;
}

/**
 * Everyone who could get an offer, for "Reaches N customers" and the "Selected customers" picker. One read per
 * customer (up to 1000), cached for 5 minutes. No plans are read any more (the item audience is gone).
 */
export function loadMembers(bid: string): Promise<PickMember[]> {
  return readCache.get(`offerMembers:${bid}`, 5 * MINUTE, async () => {
    const cs = await getDocs(query(col(bid, "customers"), limit(1000)));
    return cs.docs
      .map((d) => ({ id: d.id, c: d.data() as Customer }))
      .filter((x) => x.c.status !== "removed")
      .map((x) => ({ customerId: x.id, areaId: x.c.areaId, name: x.c.name, sub: [x.c.flat ?? x.c.houseNo, x.c.phone].filter(Boolean).join(" · ") }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
}
