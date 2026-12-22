import {
  DEFAULT_TZ,
  today,
  latestGeneralRate,
  type Area,
  type CustomUnit,
  type DeliverySettings,
  type Item,
  type Rate,
  type StaffInvite,
} from "@doordelee/shared";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { toast } from "sonner";
import { rememberRole } from "@/lib/auth-actions";
import { readCache } from "@/lib/cache";
import { auth, db } from "@/lib/firebase";

export const DEFAULT_DELIVERY: DeliverySettings = {
  days: [1, 2, 3, 4, 5, 6],
  shifts: {
    morning: { on: true, fromMin: 5 * 60 + 30, toMin: 8 * 60 },
    evening: { on: false, fromMin: 17 * 60, toMin: 19 * 60 },
  },
  cutoffMin: 21 * 60,
  cutoffApplies: "nightBefore",
};

export const TOTAL_STEPS = 7;

/** The business doc as the wizard reads it. */
export type BusinessDoc = {
  name: string;
  ownerName: string;
  phone: string;
  whatsapp: string;
  upiId: string;
  lang: "en" | "hi" | "mr";
  tz: string;
  customUnits: CustomUnit[];
  staffInvites: StaffInvite[];
  joinCodes?: { customer?: string; staff?: string };
  delivery: DeliverySettings;
  setupStep: number;
  setupDone: boolean;
  demo?: boolean;
};

export type SetupData = {
  bid: string;
  business: BusinessDoc;
  items: (Item & { id: string })[];
  /** Latest rate in paise, keyed `${itemId}:${packSizeId}`. */
  rates: Record<string, number>;
  areas: (Area & { id: string })[];
  customerCount: number;
};

function uid(): string {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error("Not signed in");
  return u;
}

/** Writes queue offline and sync later, so the wizard never waits on the network; failures show a toast. */
export function track(p: Promise<unknown>) {
  p.catch((e) => {
    console.error(e);
    toast.error("Could not save. Check your connection and try again.");
  });
}

const bizRef = (bid: string) => doc(db, "businesses", bid);
const col = (bid: string, name: string) => collection(db, "businesses", bid, name);

export async function loadSetup(bid: string): Promise<SetupData | null> {
  const biz = await getDoc(bizRef(bid));
  if (!biz.exists()) return null;
  const d = biz.data();
  const business: BusinessDoc = {
    name: d.name ?? "",
    ownerName: d.ownerName ?? "",
    phone: d.phone ?? "",
    whatsapp: d.whatsapp ?? "",
    upiId: d.upiId ?? "",
    lang: d.lang ?? "en",
    tz: d.tz ?? DEFAULT_TZ,
    customUnits: d.customUnits ?? [],
    staffInvites: d.staffInvites ?? [],
    joinCodes: d.joinCodes,
    delivery: d.delivery ?? DEFAULT_DELIVERY,
    setupStep: d.setupStep ?? 1,
    setupDone: d.setupDone ?? false,
    demo: d.demo === true,
  };
  const [items, rates, areas, customers] = await Promise.all([
    getDocs(col(bid, "items")),
    getDocs(col(bid, "rates")),
    getDocs(col(bid, "areas")),
    getDocs(query(col(bid, "customers"), limit(500))),
  ]);
  // The wizard edits the normal rate only; day-specific rates (Sunday price) are managed in Settings, Items and rates.
  const all = rates.docs.map((r) => r.data() as Rate);
  const latest: Record<string, { amount: number }> = {};
  for (const x of all) {
    const key = `${x.itemId}:${x.packSizeId}`;
    if (latest[key]) continue;
    const best = latestGeneralRate(all, x.itemId, x.packSizeId);
    if (best) latest[key] = { amount: best.amount };
  }
  return {
    bid,
    business,
    items: items.docs.map((i) => ({ id: i.id, ...(i.data() as Item) })),
    rates: Object.fromEntries(Object.entries(latest).map(([k, v]) => [k, v.amount])),
    areas: areas.docs
      .map((a) => ({ id: a.id, ...(a.data() as Area) }))
      .sort((a, b) => a.routeOrder - b.routeOrder),
    customerCount: customers.size,
  };
}

export type ProfileInput = {
  name: string;
  ownerName: string;
  phone: string;
  whatsapp: string;
  upiId: string;
  lang: "en" | "hi" | "mr";
};

/** What staff and customers may read about a vendor. They cannot read the business doc itself. */
function publicProfile(bid: string, p: ProfileInput, tz: string, delivery: DeliverySettings) {
  return {
    businessId: bid,
    // Lets a helper tell the owner's marks from a colleague's, without reading names or the business doc.
    ownerUid: uid(),
    name: p.name,
    ownerName: p.ownerName,
    upiId: p.upiId,
    phone: p.phone,
    whatsapp: p.whatsapp,
    tz,
    cutoffMin: delivery.cutoffMin,
    cutoffApplies: delivery.cutoffApplies,
    days: delivery.days,
  };
}

/**
 * Creates the business and the owner's member doc in one batch (rules require both together).
 * The public profile follows in a second batch, because rules read the business doc as it was before a batch.
 */
export function createBusiness(p: ProfileInput, opts: { demo?: boolean } = {}): string {
  const me = uid();
  const ref = doc(collection(db, "businesses"));
  const bid = ref.id;
  const name = p.name.trim() || "My business";
  const batch = writeBatch(db);
  batch.set(ref, {
    businessId: bid,
    ownerUid: me,
    ...p,
    name,
    currency: "INR",
    tz: DEFAULT_TZ,
    delivery: DEFAULT_DELIVERY,
    customUnits: [],
    staffInvites: [],
    setupStep: 1,
    setupDone: false,
    ...(opts.demo ? { demo: true } : {}),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "businesses", bid, "members", me), {
    businessId: bid,
    uid: me,
    role: "owner",
    areaIds: [],
    status: "active",
    name: p.ownerName || null,
    businessName: name,
    ...(opts.demo ? { demo: true } : {}),
  });
  track(batch.commit());
  track(setDoc(doc(db, "businesses", bid, "public", "profile"), publicProfile(bid, { ...p, name }, DEFAULT_TZ, DEFAULT_DELIVERY)));
  track(rememberRole(me, "owner", bid));
  return bid;
}

export function saveProfile(bid: string, current: BusinessDoc, p: ProfileInput) {
  const name = p.name.trim() || "My business";
  const batch = writeBatch(db);
  batch.update(bizRef(bid), { ...p, name });
  batch.update(doc(db, "businesses", bid, "members", uid()), { name: p.ownerName || null, businessName: name });
  batch.set(doc(db, "businesses", bid, "public", "profile"), publicProfile(bid, { ...p, name }, current.tz, current.delivery));
  track(batch.commit());
}

export function saveDelivery(bid: string, current: BusinessDoc, delivery: DeliverySettings) {
  const batch = writeBatch(db);
  batch.update(bizRef(bid), { delivery });
  // Staff and customers read tz and the cutoff from the public profile.
  batch.set(
    doc(db, "businesses", bid, "public", "profile"),
    { cutoffMin: delivery.cutoffMin, cutoffApplies: delivery.cutoffApplies, days: delivery.days, tz: current.tz },
    { merge: true },
  );
  track(batch.commit());
}

export function setStep(bid: string, step: number) {
  track(updateDoc(bizRef(bid), { setupStep: step }));
}

export function finishSetup(bid: string) {
  track(updateDoc(bizRef(bid), { setupDone: true, setupStep: TOTAL_STEPS }));
}

export function saveInvites(bid: string, staffInvites: StaffInvite[]) {
  track(updateDoc(bizRef(bid), { staffInvites }));
}

export function saveCustomUnits(bid: string, customUnits: CustomUnit[]) {
  track(updateDoc(bizRef(bid), { customUnits }));
}

export type PackDraft = { id: string; label: string; qty: number; amount: number };
export type ItemDraft = {
  id: string;
  templateKey: string | null;
  name: string;
  unit: string;
  kind: "recurring" | "onDemand";
  packs: PackDraft[];
};

/** Saves the chosen items. A changed rate becomes a new rate doc (history is kept); removed items are deleted. */
export function saveItems(data: SetupData, drafts: ItemDraft[]): Pick<SetupData, "items" | "rates"> {
  const { bid } = data;
  const effectiveFrom = today(data.business.tz);
  const batch = writeBatch(db);
  const keep = new Set(drafts.map((d) => d.id));
  for (const old of data.items) if (!keep.has(old.id)) batch.delete(doc(db, "businesses", bid, "items", old.id));
  for (const d of drafts) {
    const item: Item = {
      businessId: bid,
      name: d.name,
      templateKey: d.templateKey,
      unit: d.unit,
      kind: d.kind,
      packSizes: d.packs.map((p) => ({ id: p.id, label: p.label, qty: p.qty })),
      active: true,
    };
    batch.set(doc(db, "businesses", bid, "items", d.id), item);
    for (const p of d.packs) {
      if (data.rates[`${d.id}:${p.id}`] === p.amount) continue;
      const rate: Omit<Rate, "createdAt"> & { createdAt: unknown } = {
        businessId: bid,
        itemId: d.id,
        packSizeId: p.id,
        effectiveFrom,
        amount: p.amount,
        createdAt: serverTimestamp(),
      };
      batch.set(doc(collection(db, "businesses", bid, "rates")), rate);
    }
  }
  track(batch.commit());
  readCache.drop(`rates:${bid}`);
  const rates: Record<string, number> = {};
  const items = drafts.map((d) => {
    d.packs.forEach((p) => (rates[`${d.id}:${p.id}`] = p.amount));
    return {
      id: d.id, businessId: bid, name: d.name, templateKey: d.templateKey, unit: d.unit, kind: d.kind, active: true,
      packSizes: d.packs.map((p) => ({ id: p.id, label: p.label, qty: p.qty })),
    };
  });
  return { items, rates };
}

/** Saves areas in route order and removes the ones the owner deleted. */
export type AreaDraft = Pick<Area, "kind" | "name" | "wings"> & { id?: string };

export function saveAreas(data: SetupData, list: AreaDraft[]) {
  const { bid } = data;
  const batch = writeBatch(db);
  const keep = new Set(list.map((a) => a.id).filter(Boolean));
  for (const old of data.areas) if (!keep.has(old.id)) batch.delete(doc(db, "businesses", bid, "areas", old.id));
  const saved = list.map((a, i) => {
    const id = a.id ?? doc(collection(db, "businesses", bid, "areas")).id;
    const area: Area = { businessId: bid, kind: a.kind, name: a.name, routeOrder: i, wings: a.wings };
    batch.set(doc(db, "businesses", bid, "areas", id), area);
    return { id, ...area };
  });
  track(batch.commit());
  return saved;
}

// ---------- Sample data ("Try with sample data") ----------

const SAMPLE_PROFILE: ProfileInput = {
  name: "Sample Dairy (demo)",
  ownerName: "",
  phone: "",
  whatsapp: "",
  upiId: "sampledairy@upi",
  lang: "en",
};

/** Creates a clearly labelled demo vendor with items, rates, areas and customers. Deleted with one tap. */
export function createDemoBusiness(ownerName: string): string {
  const bid = createBusiness({ ...SAMPLE_PROFILE, ownerName }, { demo: true });
  const at = today(DEFAULT_TZ);
  const batch = writeBatch(db);
  const set = (path: string[], data: Record<string, unknown>) => batch.set(doc(db, "businesses", bid, ...(path as [string, ...string[]])), data);
  const rate = (itemId: string, packSizeId: string, amount: number) =>
    batch.set(doc(collection(db, "businesses", bid, "rates")), {
      businessId: bid, itemId, packSizeId, effectiveFrom: at, amount, createdAt: serverTimestamp(),
    });

  set(["items", "milkCow"], {
    businessId: bid, name: "Milk – Cow", templateKey: "milkCow", unit: "L", kind: "recurring", active: true,
    packSizes: [{ id: "h", label: "500 ml", qty: 0.5 }, { id: "f", label: "1 L", qty: 1 }],
  });
  rate("milkCow", "h", 4000); rate("milkCow", "f", 7800);
  set(["items", "curd"], {
    businessId: bid, name: "Curd", templateKey: "curd", unit: "kg", kind: "recurring", active: true,
    packSizes: [{ id: "h", label: "500 g", qty: 0.5 }],
  });
  rate("curd", "h", 3500);
  set(["items", "newspaper"], {
    businessId: bid, name: "Newspaper", templateKey: "newspaper", unit: "copy", kind: "recurring", active: true,
    packSizes: [{ id: "c", label: "1 copy", qty: 1 }],
  });
  rate("newspaper", "c", 600);

  set(["areas", "greenValley"], {
    businessId: bid, kind: "society", name: "Green Valley", routeOrder: 0,
    wings: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
  });
  set(["areas", "lakeView"], { businessId: bid, kind: "houses", name: "Lake View Row Houses", routeOrder: 1, wings: [] });

  const names = ["Anita Joshi", "Rahul Kulkarni", "Sunita Rao", "Imran Shaikh", "Meera Nair", "Vikram Patil", "Pooja Desai", "Sanjay More", "Kavita Iyer", "Arun Bhosale", "Nisha Gupta", "Deepak Pawar"];
  names.forEach((name, i) => {
    const cid = `demo${i + 1}`;
    const house = i >= 9;
    set(["customers", cid], {
      businessId: bid, name, phone: null, status: "active", source: "sample",
      areaId: house ? "lakeView" : "greenValley",
      wingId: house ? null : i < 5 ? "a" : "b",
      flat: house ? null : String(101 + (i % 5) * 100 + (i % 3)),
      houseNo: house ? String(i - 8) : null,
      createdAt: serverTimestamp(),
    });
    const lines = [
      i % 3 === 0
        ? { itemId: "milkCow", packSizeId: "f", qty: 1 }
        : { itemId: "milkCow", packSizeId: "h", qty: i % 2 ? 2 : 1 },
    ];
    if (i % 4 === 1) lines.push({ itemId: "curd", packSizeId: "h", qty: 1 });
    if (i % 3 === 2) lines.push({ itemId: "newspaper", packSizeId: "c", qty: 1 });
    set(["plans", `${cid}_p1`], {
      businessId: bid, customerId: cid, effectiveFrom: at, schedule: { kind: "daily" }, items: lines,
    });
  });
  // Batches commit in order, so the business and member docs (first batch) exist when these are checked.
  track(batch.commit());
  setStep(bid, TOTAL_STEPS);
  finishSetup(bid);
  return bid;
}

const SUBCOLLECTIONS = [
  "items", "rates", "itemCosts", "areas", "customers", "plans", "orderChanges", "pauses", "holidays", "offers",
  "deliveries", "changeLog", "ledger", "bills", "paymentClaims", "notifications", "dailySummaries", "backups",
  "joinRequests", "public", "members",
];

/** Deletes a sample business page by page. Rules allow it only when the business has demo: true. */
export async function deleteDemoBusiness(bid: string): Promise<void> {
  const biz = await getDoc(bizRef(bid));
  if (!biz.exists() || biz.get("demo") !== true) throw new Error("Only sample businesses can be deleted here");
  for (const kind of ["customer", "staff"] as const) {
    const code = biz.get(`joinCodes.${kind}`) as string | undefined;
    if (code) await deleteDoc(doc(db, "joinCodes", code));
  }
  for (const name of SUBCOLLECTIONS) {
    for (;;) {
      const page = await getDocs(query(col(bid, name), limit(400)));
      if (page.empty) break;
      const batch = writeBatch(db);
      page.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  await deleteDoc(bizRef(bid));
  await rememberRole(uid(), "owner", null);
}
