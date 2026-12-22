import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

// Run with `npm run test:rules` (starts the Firestore and Storage emulators; needs Java 21+).
let env: RulesTestEnvironment;

const OWNER = "owner1";
const OWNER2 = "owner2";
const STAFF = "staff1";
const STAFF_OFF = "staff2";
const CUST = "cust1";
const CUST2 = "cust2";
const now = () => Timestamp.now();
/** The IST day (YYYY-MM-DD) of a time in ms, as the rules compute it. */
const istDay = (ms: number) => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
const HOUR = 3_600_000;
const TODAY = istDay(Date.now());
const LATE = Date.now() - 26 * HOUR; // an offline mark from yesterday, synced today
const OLD = Date.now() - 5 * 24 * HOUR;

type Token = Parameters<RulesTestEnvironment["authenticatedContext"]>[1];
/** The default test user signs in with Google, whose email is always verified. */
const GOOGLE: Token = { email_verified: true, firebase: { sign_in_provider: "google.com" } };
const db = (uid: string | null, token: Token = GOOGLE): Firestore =>
  (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-doordelee",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});
afterAll(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore() as unknown as Firestore;
    const put = (path: string, data: Record<string, unknown>) => setDoc(doc(s, path), data);
    for (const [bid, owner] of [["b1", OWNER], ["b2", OWNER2]] as const) {
      await put(`businesses/${bid}`, { businessId: bid, ownerUid: owner, name: bid });
      await put(`businesses/${bid}/members/${owner}`, { businessId: bid, uid: owner, role: "owner", areaIds: [], status: "active" });
      await put(`businesses/${bid}/public/profile`, { businessId: bid, name: `Vendor ${bid}` });
      await put(`businesses/${bid}/items/milk`, { businessId: bid, name: "Milk" });
      await put(`businesses/${bid}/rates/r1`, { businessId: bid, itemId: "milk", amount: 6000 });
      await put(`businesses/${bid}/itemCosts/milk`, { businessId: bid, itemId: "milk", per: "unit", amount: 4800 });
      await put(`businesses/${bid}/areas/a1`, { businessId: bid, name: "Green Valley", kind: "society" });
    }
    await put(`businesses/b1/members/${STAFF}`, { businessId: "b1", uid: STAFF, role: "staff", areaIds: ["a1"], status: "active" });
    await put(`businesses/b1/members/${STAFF_OFF}`, { businessId: "b1", uid: STAFF_OFF, role: "staff", areaIds: ["a1"], status: "removed" });
    await put("businesses/b1/areas/a2", { businessId: "b1", name: "Sunrise", kind: "society" });
    await put("businesses/b1/customers/c1", { businessId: "b1", name: "Mr. Patil", phone: "+919800000001", linkedUid: CUST, areaId: "a1" });
    await put("businesses/b1/customers/c2", { businessId: "b1", name: "Mr. Joshi", linkedUid: CUST2, areaId: "a2" });
    await put(`users/${CUST}`, { phoneVerified: false });
    await put(`users/${CUST}/links/b1`, { businessId: "b1", customerId: "c1" });
    await put(`users/${CUST2}/links/b1`, { businessId: "b1", customerId: "c2" });
    const delivery = (id: string, extra: Record<string, unknown>) =>
      put(`businesses/b1/deliveries/${id}`, {
        businessId: "b1", date: TODAY, routeOrder: 1, builtAt: now(), lines: [{ itemId: "milk", planned: 1, delivered: 0 }],
        status: "pending", reason: null, note: null, markedBy: null, markedAt: null, ...extra,
      });
    await delivery("d1", { customerId: "c1", customerUid: CUST, areaId: "a1" });
    await delivery("d2", { customerId: "c2", customerUid: CUST2, areaId: "a2" });
    await delivery("d3", { customerId: "c3", areaId: "a1", status: "delivered", markedBy: OWNER, markedAt: now() });
    await delivery("d4", { customerId: "c4", areaId: "a1", date: istDay(LATE) });
    await delivery("d5", { customerId: "c5", areaId: "a1", date: istDay(OLD) });
    await put("businesses/b2/deliveries/x1", { businessId: "b2", customerId: "z1", areaId: "a1", date: "2026-12-22", status: "pending" });
    await put("businesses/b1/ledger/open_c1_1", { businessId: "b1", customerId: "c1", customerUid: CUST, type: "openingDue", amountPaise: 50000, createdBy: OWNER });
    await put("businesses/b1/ledger/open_c2_1", { businessId: "b1", customerId: "c2", customerUid: CUST2, type: "openingDue", amountPaise: 9000, createdBy: OWNER });
    await put("businesses/b1/bills/c1_2026-11", { businessId: "b1", customerId: "c1", customerUid: CUST, totalPaise: 180000 });
    await put("businesses/b1/paymentClaims/p1", { businessId: "b1", customerId: "c1", customerUid: CUST, customerName: "Mr. Patil", amountPaise: 180000, utr: null, paidOn: "2026-12-21", note: null, status: "claimed" });
    await put("businesses/b1/dailySummaries/2026-12-22", { businessId: "b1", date: "2026-12-22", counts: {} });
    const code = { businessId: "b1", businessName: "Vendor b1", customerId: null, active: true, expiresAt: null, createdBy: OWNER, areas: [] };
    await put("joinCodes/482913", { ...code, kind: "customer" });
    await put("joinCodes/111111", { ...code, kind: "staff", expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000) });
    await put("joinCodes/222222", { ...code, kind: "customer", active: false });
    await put("joinCodes/333333", { ...code, kind: "staff", expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    await put("joinCodes/444444", { ...code, kind: "customer", customerId: "c9" });
    await put("joinCodes/555555", { ...code, businessId: "b2", businessName: "Vendor b2", createdBy: OWNER2, kind: "customer" });
    await put("businesses/b1/customers/c9", { businessId: "b1", name: "Mrs. Nair", linkedUid: null, areaId: "a1" });
    await put("businesses/b1/ledger/open_c9_1", { businessId: "b1", customerId: "c9", type: "openingDue", amountPaise: 12000, createdBy: OWNER });
  });
});

describe("vendor isolation", () => {
  it("owner reads and writes only their own business", async () => {
    await assertSucceeds(getDoc(doc(db(OWNER), "businesses/b1/customers/c1")));
    await assertSucceeds(getDocs(collection(db(OWNER), "businesses/b1/deliveries")));
    await assertFails(getDoc(doc(db(OWNER), "businesses/b2")));
    await assertFails(getDocs(collection(db(OWNER), "businesses/b2/deliveries")));
    await assertFails(getDoc(doc(db(OWNER), "businesses/b2/itemCosts/milk")));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b2/items/ghee"), { businessId: "b2", name: "Ghee" }));
    await assertFails(getDoc(doc(db(OWNER2), "businesses/b1/customers/c1")));
  });

  it("every record must carry its own businessId", async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/items/ghee"), { businessId: "b1", name: "Ghee" }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/items/curd"), { businessId: "b2", name: "Curd" }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/items/curd"), { name: "Curd" }));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/customers/c1"), { businessId: "b2" }));
  });

  it("creating a business needs the owner member doc in the same batch", async () => {
    const d = db("newOwner");
    const b = writeBatch(d);
    b.set(doc(d, "businesses/b9"), { businessId: "b9", ownerUid: "newOwner", name: "New Dairy" });
    b.set(doc(d, "businesses/b9/members/newOwner"), { businessId: "b9", uid: "newOwner", role: "owner", areaIds: [], status: "active" });
    await assertSucceeds(b.commit());
    await assertFails(setDoc(doc(d, "businesses/b8"), { businessId: "b8", ownerUid: "newOwner" }));
    await assertFails(setDoc(doc(db("x"), "businesses/b7"), { businessId: "b7", ownerUid: OWNER }));
  });

  it("ownership cannot be transferred from the client", async () => {
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1"), { ownerUid: OWNER2 }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "businesses/b1"), { name: "Sharma Dairy" }));
  });

  it("owner cannot make another owner or staff themselves into another business", async () => {
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/members/someone"), { businessId: "b1", uid: "someone", role: "owner", areaIds: [], status: "active" }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b2/members/" + OWNER), { businessId: "b2", uid: OWNER, role: "owner", areaIds: [], status: "active" }));
    await assertSucceeds(updateDoc(doc(db(OWNER), `businesses/b1/members/${STAFF}`), { areaIds: ["a1", "a2"] }));
  });

  it("signed-out users read nothing", async () => {
    await assertFails(getDoc(doc(db(null), "businesses/b1/public/profile")));
    await assertFails(getDoc(doc(db(null), "businesses/b1/deliveries/d1")));
  });
});

describe("day sheet", () => {
  it("a second sheet build never overwrites a doc; normal marks still work", async () => {
    const o = db(OWNER);
    const d3 = doc(o, "businesses/b1/deliveries/d3");
    await assertFails(setDoc(d3, { businessId: "b1", date: TODAY, customerId: "c3", areaId: "a1", status: "pending", markedBy: null, markedAt: null, builtAt: now() }));
    await assertFails(updateDoc(d3, { date: "2020-01-01" }));
    await assertSucceeds(updateDoc(d3, { status: "notDelivered", reason: "Out of stock", markedBy: OWNER, markedAt: now() }));
    const id = `${TODAY}_c7`;
    await assertSucceeds(setDoc(doc(o, `businesses/b1/deliveries/${id}`), { businessId: "b1", date: TODAY, customerId: "c7", areaId: "a1", status: "pending", markedAt: null, builtAt: now() }));
    await assertFails(setDoc(doc(o, "businesses/b1/deliveries/wrong_id"), { businessId: "b1", date: TODAY, customerId: "c8", areaId: "a1", status: "pending", builtAt: now() }));
  });
});

describe("money is append-only", () => {
  const entry = { businessId: "b1", customerId: "c1", type: "payment", amountPaise: -50000, period: "2026-12", createdBy: OWNER };
  it("owner creates ledger entries but never edits or deletes them", async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_1"), entry));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/ledger/open_c1_1"), { amountPaise: 0 }));
    await assertFails(deleteDoc(doc(db(OWNER), "businesses/b1/ledger/open_c1_1")));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_2"), { ...entry, amountPaise: -500.5 }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_3"), { ...entry, type: "balance" }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_4"), { ...entry, createdBy: STAFF }));
  });
  it("checks sign, period and amount of every entry", async () => {
    const o = db(OWNER);
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_5"), { ...entry, amountPaise: 50000 })); // payment must be a credit
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_6"), { ...entry, amountPaise: 0 }));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_7"), { ...entry, period: "2026-13" }));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_8"), { ...entry, period: null }));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/open_c1_9"), { ...entry, type: "openingDue", amountPaise: -100 }));
    await assertSucceeds(setDoc(doc(o, "businesses/b1/ledger/open_c1_9"), { ...entry, type: "openingDue", amountPaise: 100, period: "before" }));
    await assertSucceeds(setDoc(doc(o, "businesses/b1/ledger/adj_1"), { ...entry, type: "adjustment", amountPaise: -2500, note: "sour milk" }));
  });
  it("rates keep their history; day-specific rates are lists of ISO weekdays", async () => {
    const r = { businessId: "b1", itemId: "milk", packSizeId: "p1", effectiveFrom: "2026-12-01", amount: 6200 };
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/rates/r2"), r));
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/rates/r3"), { ...r, weekdays: [7], amount: 1000 }));
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/rates/r4"), { ...r, weekdays: [7], amount: 0, cleared: true }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/rates/r5"), { ...r, weekdays: [0] }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/rates/r6"), { ...r, amount: -1 }));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/rates/r1"), { amount: 1 }));
  });
  it("month close writes a bill doc and its ledger entry together, once", async () => {
    const o = db(OWNER);
    const bill = { businessId: "b1", customerId: "c1", month: "2026-12", lines: [], skippedDays: [], unpriced: 0, charges: 240000, ledgerEntryId: "bill_c1_2026-12" };
    const led = { businessId: "b1", customerId: "c1", type: "bill", amountPaise: 240000, period: "2026-12", refId: "c1_2026-12", createdBy: OWNER };
    // Alone, neither may be written.
    await assertFails(setDoc(doc(o, "businesses/b1/bills/c1_2026-12"), bill));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/bill_c1_2026-12"), led));
    // Amounts must match, and the ledger id must be bill_{customer}_{month}.
    const bad = writeBatch(o);
    bad.set(doc(o, "businesses/b1/bills/c1_2026-12"), bill);
    bad.set(doc(o, "businesses/b1/ledger/bill_c1_2026-12"), { ...led, amountPaise: 1 });
    await assertFails(bad.commit());
    const wrongId = writeBatch(o);
    wrongId.set(doc(o, "businesses/b1/bills/c1_2026-12"), bill);
    wrongId.set(doc(o, "businesses/b1/ledger/bill_x"), led);
    await assertFails(wrongId.commit());
    const ok = writeBatch(o);
    ok.set(doc(o, "businesses/b1/bills/c1_2026-12"), bill);
    ok.set(doc(o, "businesses/b1/ledger/bill_c1_2026-12"), led);
    ok.update(doc(o, "businesses/b1/customers/c1"), { duePaise: 240000, dueSince: "2026-12" });
    await assertSucceeds(ok.commit());
    // A second close of the same month fails (create-only).
    const again = writeBatch(o);
    again.set(doc(o, "businesses/b1/bills/c1_2026-12"), bill);
    again.set(doc(o, "businesses/b1/ledger/bill_c1_2026-12"), led);
    await assertFails(again.commit());
  });
  it("bills: the owner records only sentAt afterwards", async () => {
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/bills/c1_2026-10"), { businessId: "b1", totalPaise: 1 }));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/bills/c1_2026-11"), { totalPaise: 1 }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "businesses/b1/bills/c1_2026-11"), { sentAt: now() }));
  });
  it("function-only collections are read-only for the owner", async () => {
    await assertSucceeds(getDoc(doc(db(OWNER), "businesses/b1/dailySummaries/2026-12-22")));
    // Phase 1: the owner's device rewrites the daily summary snapshot (a function in Phase 2).
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/dailySummaries/2026-12-22"), { businessId: "b1", counts: {} }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/changeLog/x"), { businessId: "b1" }));
  });
});

describe("staff see only their route", () => {
  it("reads deliveries in assigned areas only", async () => {
    const s = db(STAFF);
    await assertSucceeds(getDoc(doc(s, "businesses/b1/deliveries/d1")));
    await assertFails(getDoc(doc(s, "businesses/b1/deliveries/d2")));
    await assertSucceeds(getDocs(query(collection(s, "businesses/b1/deliveries"), where("areaId", "in", ["a1"]), where("date", "==", TODAY))));
    await assertSucceeds(getDocs(query(collection(s, "businesses/b1/deliveries"), where("date", "==", TODAY), where("areaId", "==", "a1"))));
    await assertFails(getDocs(query(collection(s, "businesses/b1/deliveries"), where("date", "==", TODAY))));
    await assertFails(getDoc(doc(s, "businesses/b2/deliveries/x1")));
  });

  it("never sees customers, money, rates or costs", async () => {
    const s = db(STAFF);
    for (const p of ["businesses/b1/customers/c1", "businesses/b1/rates/r1", "businesses/b1/itemCosts/milk",
      "businesses/b1/ledger/open_c1_1", "businesses/b1/bills/c1_2026-11", "businesses/b1", "businesses/b1/dailySummaries/2026-12-22"]) {
      await assertFails(getDoc(doc(s, p)));
    }
    await assertSucceeds(getDoc(doc(s, "businesses/b1/items/milk")));
    await assertSucceeds(getDoc(doc(s, "businesses/b1/areas/a1")));
    await assertSucceeds(getDoc(doc(s, "businesses/b1/public/profile")));
  });

  it("marks delivered or not delivered, status fields only", async () => {
    const d1 = doc(db(STAFF), "businesses/b1/deliveries/d1");
    await assertSucceeds(updateDoc(d1, { status: "delivered", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(d1, { status: "delivered", markedBy: STAFF, markedAt: now(), lines: [] }));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d1"), { status: "skipped", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d2"), { status: "delivered", markedBy: STAFF, markedAt: now() }));
  });

  it("records who and when, and offline marks may arrive late but not from the future", async () => {
    const d1 = doc(db(STAFF), "businesses/b1/deliveries/d1");
    await assertFails(updateDoc(d1, { status: "delivered", markedBy: OWNER, markedAt: now() }));
    await assertFails(updateDoc(d1, { status: "delivered", markedBy: STAFF }));
    await assertFails(updateDoc(d1, { status: "delivered", markedBy: STAFF, markedAt: Timestamp.fromMillis(Date.now() + 3_600_000) }));
    await assertFails(updateDoc(d1, { status: "notDelivered", reason: "anything", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(d1, { status: "notDelivered", reason: "Other", note: "x".repeat(301), markedBy: STAFF, markedAt: now() }));
    await assertSucceeds(updateDoc(d1, { status: "notDelivered", reason: "Door locked", markedBy: STAFF, markedAt: now() }));
    // Late sync: yesterday's mark on yesterday's delivery still lands.
    await assertSucceeds(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d4"), { status: "delivered", markedBy: STAFF, markedAt: Timestamp.fromMillis(LATE) }));
  });

  it("marks only the delivery's own day", async () => {
    const s = db(STAFF);
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF, markedAt: Timestamp.fromMillis(LATE) }));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d4"), { status: "delivered", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d5"), { status: "delivered", markedBy: STAFF, markedAt: Timestamp.fromMillis(OLD) }));
  });

  it("undoes only their own marks", async () => {
    const s = db(STAFF);
    await assertSucceeds(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF, markedAt: now() }));
    await assertSucceeds(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { status: "pending", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d3"), { status: "pending", markedBy: STAFF, markedAt: now() }));
  });

  it("cannot change a day the owner credited from a Not received complaint", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore() as unknown as Firestore, "businesses/b1/deliveries/d1"), { status: "delivered", creditId: "x" }));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d1"), { status: "notDelivered", reason: "Door locked", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d1"), { status: "pending", markedBy: STAFF, markedAt: now() }));
  });

  it("removed staff lose access", async () => {
    await assertFails(getDoc(doc(db(STAFF_OFF), "businesses/b1/deliveries/d1")));
    await assertFails(updateDoc(doc(db(STAFF_OFF), "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF_OFF, markedAt: now() }));
  });

  it("cannot change their own areas or role", async () => {
    await assertFails(updateDoc(doc(db(STAFF), `businesses/b1/members/${STAFF}`), { areaIds: ["a1", "a2"] }));
    await assertSucceeds(getDoc(doc(db(STAFF), `businesses/b1/members/${STAFF}`)));
  });
});

describe("customers see only their own records", () => {
  it("reads own deliveries, ledger, bills and claims; nobody else's", async () => {
    const c = db(CUST);
    for (const p of ["deliveries/d1", "ledger/open_c1_1", "bills/c1_2026-11", "paymentClaims/p1", "customers/c1"]) {
      await assertSucceeds(getDoc(doc(c, `businesses/b1/${p}`)));
    }
    for (const p of ["deliveries/d2", "deliveries/d3", "ledger/open_c2_1", "customers/c2"]) {
      await assertFails(getDoc(doc(c, `businesses/b1/${p}`)));
    }
  });

  it("collection-group queries must filter by their own uid", async () => {
    const c = db(CUST);
    await assertSucceeds(getDocs(query(collectionGroup(c, "deliveries"), where("customerUid", "==", CUST))));
    await assertSucceeds(getDocs(query(collectionGroup(c, "ledger"), where("customerUid", "==", CUST))));
    await assertFails(getDocs(query(collectionGroup(c, "deliveries"), where("customerUid", "==", CUST2))));
    await assertFails(getDocs(collectionGroup(c, "deliveries")));
  });

  it("reads vendor public info, items and rates only when linked; never costs or the business doc", async () => {
    const c = db(CUST);
    await assertSucceeds(getDoc(doc(c, "businesses/b1/public/profile")));
    await assertSucceeds(getDoc(doc(c, "businesses/b1/items/milk")));
    await assertSucceeds(getDoc(doc(c, "businesses/b1/rates/r1")));
    await assertFails(getDoc(doc(c, "businesses/b1/itemCosts/milk")));
    await assertFails(getDoc(doc(c, "businesses/b1")));
    await assertFails(getDoc(doc(c, "businesses/b1/areas/a1")));
    await assertFails(getDoc(doc(c, "businesses/b2/public/profile")));
    await assertFails(getDoc(doc(c, "businesses/b2/rates/r1")));
  });

  it("cannot write deliveries, orders or ledger directly (functions do that)", async () => {
    const c = db(CUST);
    await assertFails(updateDoc(doc(c, "businesses/b1/deliveries/d1"), { status: "skipped" }));
    await assertFails(setDoc(doc(c, "businesses/b1/orderChanges/2026-12-23_c1"), { businessId: "b1", customerId: "c1", customerUid: CUST, skip: true }));
    await assertFails(setDoc(doc(c, "businesses/b1/ledger/x"), { businessId: "b1", customerId: "c1", customerUid: CUST, type: "payment", amountPaise: -1, createdBy: CUST }));
  });

  it("claims a payment only for their own customer record, with a deterministic id", async () => {
    const c = db(CUST);
    const claim = { businessId: "b1", customerId: "c1", customerUid: CUST, customerName: "Mr. Patil", amountPaise: 180000, utr: null, paidOn: "2026-12-21", note: null, status: "claimed", createdAt: serverTimestamp() };
    const noUtr = "businesses/b1/paymentClaims/c1_2026-12-21_180000";
    await assertSucceeds(setDoc(doc(c, noUtr), claim));
    await assertSucceeds(setDoc(doc(c, "businesses/b1/paymentClaims/c1_u412798015623"), { ...claim, utr: "412798015623" }));
    // The id must match the data, so the same payment can never become two claims.
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/p2"), claim));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c1_2026-12-21_1"), claim));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c1_uabc"), { ...claim, utr: "abc" }));
    // A replay of the same claim is an update of a claimed doc: refused, nothing changes.
    await assertFails(setDoc(doc(c, noUtr), claim));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c2_2026-12-21_180000"), { ...claim, customerId: "c2" }));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c1_2026-12-21_180000x"), { ...claim, status: "confirmed" }));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c1_2026-12-21_0"), { ...claim, amountPaise: 0 }));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c1_2026-12-21_100000001"), { ...claim, amountPaise: 100000001 }));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/c1_2026-12-21_180000"), { ...claim, confirmedPaise: 180000 }));
    await assertFails(setDoc(doc(c, "businesses/b2/paymentClaims/c1_2026-12-21_180000"), { ...claim, businessId: "b2" }));
    await assertFails(updateDoc(doc(c, "businesses/b1/paymentClaims/p1"), { status: "confirmed", decidedBy: CUST }));
    await assertFails(deleteDoc(doc(c, noUtr)));
    // Another linked customer of the same vendor cannot claim for c1.
    await assertFails(setDoc(doc(db(CUST2), "businesses/b1/paymentClaims/c1_2026-12-20_180000"), { ...claim, customerUid: CUST2, paidOn: "2026-12-20" }));
  });

  it("customers never write the ledger, not even for their own claim", async () => {
    const c = db(CUST);
    await assertFails(setDoc(doc(c, "businesses/b1/ledger/pay_p1"), { businessId: "b1", customerId: "c1", customerUid: CUST, type: "payment", amountPaise: -180000, period: "2026-12", claimId: "p1", createdBy: CUST }));
    const b = writeBatch(c);
    b.update(doc(c, "businesses/b1/paymentClaims/p1"), { status: "confirmed", confirmedPaise: 180000, ledgerEntryId: "pay_p1", decidedBy: CUST, decidedAt: serverTimestamp() });
    b.set(doc(c, "businesses/b1/ledger/pay_p1"), { businessId: "b1", customerId: "c1", type: "payment", amountPaise: -180000, period: "2026-12", claimId: "p1", createdBy: CUST });
    await assertFails(b.commit());
  });

  it("owner confirms a claim with its ledger entry in one batch, once", async () => {
    const o = db(OWNER);
    const p1 = doc(o, "businesses/b1/paymentClaims/p1");
    const pay = { businessId: "b1", customerId: "c1", customerUid: CUST, type: "payment", amountPaise: -150000, period: "2026-12", method: "upi", paidOn: "2026-12-21", refId: "p1", claimId: "p1", createdBy: OWNER, createdAt: serverTimestamp() };
    const confirm = { status: "confirmed", confirmedPaise: 150000, ledgerEntryId: "pay_p1", decidedBy: OWNER, decidedAt: serverTimestamp() };
    // Neither half alone.
    await assertFails(updateDoc(p1, confirm));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_p1"), pay));
    // The ledger amount must equal the confirmed amount, the id must be pay_{claimId}, and the claim cannot change its own amount.
    const wrongAmount = writeBatch(o);
    wrongAmount.update(p1, confirm);
    wrongAmount.set(doc(o, "businesses/b1/ledger/pay_p1"), { ...pay, amountPaise: -180000 });
    await assertFails(wrongAmount.commit());
    const wrongId = writeBatch(o);
    wrongId.update(p1, confirm);
    wrongId.set(doc(o, "businesses/b1/ledger/pay_x"), pay);
    await assertFails(wrongId.commit());
    const editsClaim = writeBatch(o);
    editsClaim.update(p1, { ...confirm, amountPaise: 150000 });
    editsClaim.set(doc(o, "businesses/b1/ledger/pay_p1"), pay);
    await assertFails(editsClaim.commit());
    // A partial amount ("Change amount") is fine.
    const ok = writeBatch(o);
    ok.update(p1, confirm);
    ok.set(doc(o, "businesses/b1/ledger/pay_p1"), pay);
    ok.update(doc(o, "businesses/b1/customers/c1"), { duePaise: 30000 });
    await assertSucceeds(ok.commit());
    // A replay from a second device fails whole: the ledger entry exists and the claim is no longer claimed.
    const again = writeBatch(o);
    again.update(p1, confirm);
    again.set(doc(o, "businesses/b1/ledger/pay_p1"), pay);
    await assertFails(again.commit());
    await assertFails(updateDoc(p1, { status: "rejected", decidedBy: OWNER }));
    // The customer cannot re-open a confirmed claim.
    await assertFails(updateDoc(doc(db(CUST), "businesses/b1/paymentClaims/p1"), { status: "claimed" }));
  });

  it("owner rejects without touching money; the customer may re-send a rejected claim", async () => {
    const id = "c1_2026-12-21_180000";
    const claim = { businessId: "b1", customerId: "c1", customerUid: CUST, customerName: "Mr. Patil", amountPaise: 180000, utr: null, paidOn: "2026-12-21", note: null, status: "claimed", createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db(CUST), `businesses/b1/paymentClaims/${id}`), claim));
    const ref = doc(db(OWNER), `businesses/b1/paymentClaims/${id}`);
    await assertFails(updateDoc(ref, { status: "rejected", decidedBy: OWNER, confirmedPaise: 1 }));
    await assertFails(updateDoc(ref, { status: "rejected", decidedBy: CUST }));
    await assertSucceeds(updateDoc(ref, { status: "rejected", decidedBy: OWNER, decidedAt: serverTimestamp(), rejectReason: "Not in my bank" }));
    await assertFails(setDoc(doc(db(CUST2), `businesses/b1/paymentClaims/${id}`), { ...claim, customerUid: CUST2 }));
    await assertSucceeds(setDoc(doc(db(CUST), `businesses/b1/paymentClaims/${id}`), { ...claim, note: "Paid again, please check" }));
  });
});

describe("users, links and join codes", () => {
  it("users edit their own profile but cannot mark their phone verified", async () => {
    await assertSucceeds(setDoc(doc(db(CUST), `users/${CUST}`), { phoneVerified: false, lastRole: "customer" }));
    await assertFails(updateDoc(doc(db(CUST), `users/${CUST}`), { phoneVerified: true }));
    await assertFails(setDoc(doc(db("newbie"), "users/newbie"), { phoneVerified: true }));
    await assertFails(getDoc(doc(db(CUST2), `users/${CUST}`)));
  });
  it("users cannot link themselves to a vendor", async () => {
    await assertSucceeds(getDoc(doc(db(CUST), `users/${CUST}/links/b1`)));
    await assertFails(setDoc(doc(db(CUST), `users/${CUST}/links/b2`), { businessId: "b2", customerId: "z1" }));
    await assertFails(setDoc(doc(db("newbie"), "users/newbie/links/b1"), { businessId: "b1", customerId: "c1" }));
  });
  it("a new user creates only their own profile", async () => {
    await assertSucceeds(setDoc(doc(db("newbie"), "users/newbie"), { displayName: "N", phone: null, phoneVerified: false, lastRole: null }));
    await assertFails(setDoc(doc(db("newbie"), "users/someoneElse"), { phoneVerified: false }));
    await assertFails(setDoc(doc(db(null), "users/newbie2"), { phoneVerified: false }));
  });
  it("a user finds their own memberships, nobody else's", async () => {
    await assertSucceeds(getDocs(query(collectionGroup(db(STAFF), "members"), where("uid", "==", STAFF))));
    await assertFails(getDocs(query(collectionGroup(db(STAFF), "members"), where("uid", "==", OWNER))));
  });
});

describe("join codes (Firestore only, no functions)", () => {
  const fresh = (bid: string, by: string) => ({
    businessId: bid, businessName: "x", kind: "customer", customerId: null, active: true, expiresAt: null, createdBy: by, areas: [],
  });
  it("any signed-in user can get a code by exact id, nobody can list", async () => {
    await assertSucceeds(getDoc(doc(db("stranger"), "joinCodes/482913")));
    await assertFails(getDoc(doc(db(null), "joinCodes/482913")));
    await assertFails(getDocs(collection(db("stranger"), "joinCodes")));
    await assertFails(getDocs(query(collection(db(OWNER), "joinCodes"), where("businessId", "==", "b1"))));
  });
  it("only the owner creates codes for their business", async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), "joinCodes/900001"), fresh("b1", OWNER)));
    await assertFails(setDoc(doc(db(OWNER), "joinCodes/900002"), fresh("b2", OWNER)));
    await assertFails(setDoc(doc(db("stranger"), "joinCodes/900003"), fresh("b1", "stranger")));
    await assertFails(setDoc(doc(db(OWNER), "joinCodes/abc123"), fresh("b1", OWNER)));
    await assertFails(setDoc(doc(db(OWNER), "joinCodes/900004"), { ...fresh("b1", OWNER), kind: "owner" }));
  });
  it("another owner cannot take over or overwrite an existing code", async () => {
    await assertFails(setDoc(doc(db(OWNER2), "joinCodes/482913"), fresh("b2", OWNER2)));
    await assertFails(updateDoc(doc(db(OWNER2), "joinCodes/482913"), { active: false }));
    await assertFails(updateDoc(doc(db(OWNER), "joinCodes/482913"), { businessId: "b2" }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "joinCodes/482913"), { active: false }));
  });
});

describe("join requests and owner approval", () => {
  const NEW = "newbie";
  const req = (extra: Record<string, unknown> = {}) => ({
    businessId: "b1", uid: NEW, code: "482913", kind: "customer", customerId: null, name: "Mrs. Rao",
    areaId: "a1", wingId: null, flat: "C-3", houseNo: null, status: "pending", createdAt: serverTimestamp(), ...extra,
  });
  const reqDoc = (uid = NEW, d = db(uid)) => doc(d, `businesses/b1/joinRequests/${uid}`);

  it("a signed-in user requests to join with a valid code", async () => {
    await assertSucceeds(setDoc(reqDoc(), req()));
    await assertSucceeds(getDoc(reqDoc()));
  });
  it("rejects bad codes, wrong kinds, other businesses and forged fields", async () => {
    await assertFails(setDoc(reqDoc(), req({ code: "222222" }))); // inactive
    await assertFails(setDoc(reqDoc(), req({ code: "333333", kind: "staff" }))); // expired
    await assertFails(setDoc(reqDoc(), req({ code: "999999" }))); // missing
    await assertFails(setDoc(reqDoc(), req({ code: "555555" }))); // code of b2
    await assertFails(setDoc(reqDoc(), req({ kind: "staff" }))); // kind mismatch
    await assertFails(setDoc(reqDoc(), req({ status: "approved" })));
    await assertFails(setDoc(reqDoc(), req({ code: "444444" }))); // personal code needs its customerId
    await assertFails(setDoc(reqDoc(), req({ linkedUid: NEW }))); // unknown field
    await assertFails(setDoc(doc(db(NEW), "businesses/b1/joinRequests/other"), req()));
    await assertFails(setDoc(reqDoc(NEW, db(null)), req()));
    await assertFails(setDoc(doc(db(OWNER), `businesses/b1/joinRequests/${OWNER}`), req({ uid: OWNER })));
  });
  it("staff codes work until they expire; personal codes carry their customer", async () => {
    await assertSucceeds(setDoc(reqDoc(), req({ code: "111111", kind: "staff", areaId: null, flat: null })));
    await assertSucceeds(setDoc(reqDoc("u2"), req({ uid: "u2", code: "444444", customerId: "c9", areaId: null, flat: null })));
  });
  it("requests are private to the requester and the owner", async () => {
    await assertSucceeds(setDoc(reqDoc(), req()));
    await assertFails(getDoc(reqDoc(NEW, db("someoneElse"))));
    await assertFails(getDocs(collection(db(NEW), "businesses/b1/joinRequests")));
    await assertSucceeds(getDocs(collection(db(OWNER), "businesses/b1/joinRequests")));
    await assertFails(getDoc(reqDoc(NEW, db(OWNER2))));
    await assertFails(getDoc(reqDoc(NEW, db(STAFF))));
  });
  it("the requester cannot approve themselves", async () => {
    await assertSucceeds(setDoc(reqDoc(), req()));
    await assertFails(updateDoc(reqDoc(), { status: "approved", decidedBy: NEW }));
    await assertSucceeds(deleteDoc(reqDoc()));
  });

  it("owner approves a customer: customer + request + link in one batch", async () => {
    await assertSucceeds(setDoc(reqDoc(), req()));
    const o = db(OWNER);
    const b = writeBatch(o);
    b.set(doc(o, "businesses/b1/customers/cNew"), { businessId: "b1", name: "Mrs. Rao", areaId: "a1", flat: "C-3", linkedUid: NEW, status: "new" });
    b.update(doc(o, `businesses/b1/joinRequests/${NEW}`), { status: "approved", customerId: "cNew", decidedBy: OWNER, decidedAt: serverTimestamp() });
    b.set(doc(o, `users/${NEW}/links/b1`), { businessId: "b1", customerId: "cNew", businessName: "Vendor b1", linkedAt: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(db(NEW), "businesses/b1/customers/cNew")));
    await assertSucceeds(getDoc(doc(db(NEW), "businesses/b1/public/profile")));
    await assertFails(updateDoc(doc(o, `businesses/b1/joinRequests/${NEW}`), { status: "rejected", decidedBy: OWNER }));
  });
  it("a link needs an approved request for that user, customer and business", async () => {
    await assertSucceeds(setDoc(reqDoc(), req()));
    const o = db(OWNER);
    // No approval in the batch.
    await assertFails(setDoc(doc(o, `users/${NEW}/links/b1`), { businessId: "b1", customerId: "c1" }));
    // Approval names a different customer than the link.
    const b = writeBatch(o);
    b.update(doc(o, `businesses/b1/joinRequests/${NEW}`), { status: "approved", customerId: "cNew", decidedBy: OWNER });
    b.set(doc(o, `users/${NEW}/links/b1`), { businessId: "b1", customerId: "c1" });
    await assertFails(b.commit());
    // Another vendor cannot link the user to b1, nor to itself without a request.
    await assertFails(setDoc(doc(db(OWNER2), `users/${NEW}/links/b1`), { businessId: "b1", customerId: "c1" }));
    await assertFails(setDoc(doc(db(OWNER2), `users/${NEW}/links/b2`), { businessId: "b2", customerId: "z1" }));
  });
  it("owner approves staff: request + member doc in one batch, never without approval", async () => {
    await assertFails(setDoc(doc(db(OWNER), `businesses/b1/members/${NEW}`), { businessId: "b1", uid: NEW, role: "staff", areaIds: [], status: "active" }));
    await assertSucceeds(setDoc(reqDoc(), req({ code: "111111", kind: "staff", areaId: null, flat: null })));
    const o = db(OWNER);
    const b = writeBatch(o);
    b.update(doc(o, `businesses/b1/joinRequests/${NEW}`), { status: "approved", customerId: null, decidedBy: OWNER, decidedAt: serverTimestamp() });
    b.set(doc(o, `businesses/b1/members/${NEW}`), { businessId: "b1", uid: NEW, role: "staff", areaIds: [], status: "active", name: "Mrs. Rao" });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(db(NEW), "businesses/b1/items/milk")));
  });
  it("an approved customer request cannot make staff", async () => {
    await assertSucceeds(setDoc(reqDoc(), req()));
    const o = db(OWNER);
    const b = writeBatch(o);
    b.update(doc(o, `businesses/b1/joinRequests/${NEW}`), { status: "approved", customerId: "cNew", decidedBy: OWNER });
    b.set(doc(o, `businesses/b1/members/${NEW}`), { businessId: "b1", uid: NEW, role: "staff", areaIds: [], status: "active" });
    await assertFails(b.commit());
  });
  it("linking an existing customer stamps customerUid on money docs once, nothing else", async () => {
    const o = db(OWNER);
    await assertSucceeds(updateDoc(doc(o, "businesses/b1/ledger/open_c9_1"), { customerUid: NEW }));
    await assertFails(updateDoc(doc(o, "businesses/b1/ledger/open_c9_1"), { customerUid: "someoneElse" }));
    await assertFails(updateDoc(doc(o, "businesses/b1/ledger/open_c1_1"), { customerUid: NEW }));
    await assertFails(updateDoc(doc(o, "businesses/b1/ledger/open_c9_1"), { amountPaise: 0 }));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/ledger/open_c9_1"), { customerUid: STAFF }));
  });
});

describe("setup wizard and sample data", () => {
  const seedDemo = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const s = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(s, "businesses/demo1"), { businessId: "demo1", ownerUid: OWNER, name: "Sample", demo: true });
      await setDoc(doc(s, "businesses/demo1/members", OWNER), { businessId: "demo1", uid: OWNER, role: "owner", areaIds: [], status: "active" });
      await setDoc(doc(s, "businesses/demo1/rates/r1"), { businessId: "demo1", itemId: "milk", amount: 4000 });
      await setDoc(doc(s, "businesses/demo1/ledger/l1"), { businessId: "demo1", type: "openingDue", amountPaise: 100, createdBy: OWNER });
    });

  it("creates the business, owner member and public profile (second batch)", async () => {
    const o = db("newowner");
    const batch = writeBatch(o);
    batch.set(doc(o, "businesses/nb"), { businessId: "nb", ownerUid: "newowner", name: "New" });
    batch.set(doc(o, "businesses/nb/members/newowner"), { businessId: "nb", uid: "newowner", role: "owner", areaIds: [], status: "active" });
    await assertSucceeds(batch.commit());
    await assertSucceeds(setDoc(doc(o, "businesses/nb/public/profile"), { businessId: "nb", name: "New", tz: "Asia/Kolkata", cutoffMin: 1260 }));
    await assertSucceeds(setDoc(doc(o, "businesses/nb/items/milk"), { businessId: "nb", name: "Milk" }));
  });

  it("deletes a sample business, including rates and ledger, but never a real one", async () => {
    await seedDemo();
    const o = db(OWNER);
    await assertSucceeds(deleteDoc(doc(o, "businesses/demo1/rates/r1")));
    await assertSucceeds(deleteDoc(doc(o, "businesses/demo1/ledger/l1")));
    await assertSucceeds(deleteDoc(doc(o, "businesses/demo1/members", OWNER)));
    await assertSucceeds(deleteDoc(doc(o, "businesses/demo1")));
    await assertFails(deleteDoc(doc(db(OWNER), "businesses/b1/rates/r1")));
    await assertFails(deleteDoc(doc(db(OWNER), "businesses/b1/ledger/open_c1_1")));
    await assertFails(deleteDoc(doc(db(OWNER), "businesses/b1")));
  });

  it("does not let anyone turn a real business into a sample one", async () => {
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1"), { demo: true }));
  });

  it("does not let another owner delete a sample business", async () => {
    await seedDemo();
    await assertFails(deleteDoc(doc(db(OWNER2), "businesses/demo1/rates/r1")));
  });
});

describe("today: day sheet, marks and summaries", () => {
  it("owner writes dailySummaries; staff and customers cannot", async () => {
    const data = { businessId: "b1", date: "2026-12-22", counts: {}, load: {}, total: 0 };
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/dailySummaries/2026-12-23"), data));
    await assertFails(setDoc(doc(db(STAFF), "businesses/b1/dailySummaries/2026-12-23"), data));
    await assertFails(setDoc(doc(db(OWNER2), "businesses/b1/dailySummaries/2026-12-23"), { ...data }));
  });
  it("owner creates the day sheet; staff may only mark their own area", async () => {
    const d = { businessId: "b1", date: TODAY, customerId: "c1", areaId: "a1", routeOrder: 0, status: "pending", reason: null, note: null, markedBy: null, markedAt: null, lines: [], extras: [] };
    await assertSucceeds(setDoc(doc(db(OWNER), `businesses/b1/deliveries/${TODAY}_c1`), d));
    await assertSucceeds(updateDoc(doc(db(STAFF), `businesses/b1/deliveries/${TODAY}_c1`), { status: "delivered", reason: null, note: null, markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(doc(db(STAFF), `businesses/b1/deliveries/${TODAY}_c1`), { lines: [], markedBy: STAFF, markedAt: now() }));
  });
  it("staff query one area at a time with ==", async () => {
    await assertSucceeds(getDocs(query(collection(db(STAFF), "businesses/b1/deliveries"), where("date", "==", "2026-12-22"), where("areaId", "==", "a1"))));
  });
});

describe("customer changes: cutoff in the rules (IST)", () => {
  const plusDays = (n: number) => istDay(Date.now() + n * 24 * HOUR);
  const profile = (data: Record<string, unknown>) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, "businesses/b1/public/profile"), { businessId: "b1", name: "Vendor b1", ...data });
    });
  const change = (date: string, extra: Record<string, unknown> = {}) => ({
    businessId: "b1", date, customerId: "c1", customerUid: CUST, skip: true, lines: [], updatedAt: serverTimestamp(), ...extra,
  });
  const put = (uid: string, date: string, data = change(date)) => setDoc(doc(db(uid), `businesses/b1/orderChanges/${date}_c1`), data);

  it("accepts a change for a day whose cutoff is still ahead, rejects one whose cutoff has passed", async () => {
    // nightBefore with cutoff 00:00 would already have passed for tomorrow; 23:59 has not (unless run in the last minute).
    await profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "nightBefore" });
    await assertSucceeds(put(CUST, plusDays(2)));
    await assertFails(put(CUST, TODAY));
    await profile({ cutoffMin: 0, cutoffApplies: "nightBefore" });
    await assertFails(put(CUST, plusDays(1)));
    await assertSucceeds(put(CUST, plusDays(2)));
  });
  it("same-day cutoffs close on the day itself", async () => {
    await profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "sameDay" });
    await assertSucceeds(put(CUST, TODAY));
    await assertFails(put(CUST, istDay(Date.now() - 24 * HOUR)));
  });
  it("only the linked customer, for their own record, with the right id and keys", async () => {
    await profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "nightBefore" });
    const d = plusDays(3);
    await assertFails(put(CUST2, d)); // customerUid says CUST
    await assertFails(put(CUST2, d, change(d, { customerUid: CUST2 }))); // c1 is not CUST2's customer
    await assertFails(put("stranger", d));
    await assertFails(setDoc(doc(db(CUST), "businesses/b1/orderChanges/wrong-id"), change(d)));
    await assertFails(put(CUST, d, change(d, { price: 1 })));
    await assertFails(put(CUST, d, change(d, { businessId: "b2" })));
    await assertSucceeds(put(CUST, d));
    await assertSucceeds(deleteDoc(doc(db(CUST), `businesses/b1/orderChanges/${d}_c1`)));
  });
  it("no deleting after the cutoff, and other customers and vendors cannot read it", async () => {
    await profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "nightBefore" });
    const d = plusDays(1);
    await put(CUST, d);
    await assertFails(getDoc(doc(db(CUST2), `businesses/b1/orderChanges/${d}_c1`)));
    await assertFails(getDoc(doc(db(OWNER2), `businesses/b1/orderChanges/${d}_c1`)));
    await assertSucceeds(getDoc(doc(db(OWNER), `businesses/b1/orderChanges/${d}_c1`)));
    await profile({ cutoffMin: 0, cutoffApplies: "nightBefore" });
    await assertFails(deleteDoc(doc(db(CUST), `businesses/b1/orderChanges/${d}_c1`)));
  });
  it("pauses: own, valid range, before the cutoff of the first day", async () => {
    await profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "nightBefore" });
    const p = (from: string, to: string, extra: Record<string, unknown> = {}) => ({
      businessId: "b1", customerId: "c1", customerUid: CUST, from, to, by: "customer", createdAt: serverTimestamp(), ...extra,
    });
    await assertSucceeds(setDoc(doc(db(CUST), "businesses/b1/pauses/p1"), p(plusDays(2), plusDays(5))));
    await assertFails(setDoc(doc(db(CUST), "businesses/b1/pauses/p2"), p(plusDays(5), plusDays(2)))); // backwards
    await assertFails(setDoc(doc(db(CUST), "businesses/b1/pauses/p3"), p(TODAY, plusDays(2)))); // starts after cutoff
    await assertFails(setDoc(doc(db(CUST), "businesses/b1/pauses/p4"), p(plusDays(2), plusDays(5), { by: "owner" })));
    await assertFails(setDoc(doc(db(CUST2), "businesses/b1/pauses/p5"), p(plusDays(2), plusDays(5)))); // not CUST2's record
    await assertSucceeds(deleteDoc(doc(db(CUST), "businesses/b1/pauses/p1")));
  });
  it("pauses: 90 days at most (from and to included), cancelled only before they start", async () => {
    await profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "nightBefore" });
    const p = (from: string, to: string) => ({ businessId: "b1", customerId: "c1", customerUid: CUST, from, to, by: "customer", createdAt: serverTimestamp() });
    await assertSucceeds(setDoc(doc(db(CUST), "businesses/b1/pauses/long90"), p(plusDays(2), plusDays(2 + 89))));
    await assertFails(setDoc(doc(db(CUST), "businesses/b1/pauses/long91"), p(plusDays(2), plusDays(2 + 90))));
    await assertSucceeds(setDoc(doc(db(CUST), "businesses/b1/pauses/one"), p(plusDays(2), plusDays(2))));
    await profile({ cutoffMin: 0, cutoffApplies: "nightBefore" });
    await assertFails(deleteDoc(doc(db(CUST), "businesses/b1/pauses/long90"))); // already started or past its cutoff
  });
});

describe("Phase 2 Step 5: plan change, one-time orders, holidays, Not received", () => {
  const plusDays = (n: number) => istDay(Date.now() + n * 24 * HOUR);
  const profile = (data: Record<string, unknown>) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, "businesses/b1/public/profile"), { businessId: "b1", name: "Vendor b1", ...data });
    });
  const admin = (fn: (s: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (ctx) => { await fn(ctx.firestore() as unknown as Firestore); });
  beforeEach(() => profile({ cutoffMin: 23 * 60 + 59, cutoffApplies: "nightBefore" }));

  const plan = (from: string, extra: Record<string, unknown> = {}) => ({
    businessId: "b1", customerId: "c1", customerUid: CUST, effectiveFrom: from, schedule: { kind: "daily" }, items: [{ itemId: "milk", packSizeId: "p", qty: 2 }], by: "customer", ...extra,
  });
  it("a customer starts a new plan on an open day, not on a closed one, and can take it back before it starts", async () => {
    const d = plusDays(3);
    await assertSucceeds(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${d}`), plan(d)));
    await assertSucceeds(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${d}`), plan(d, { items: [{ itemId: "milk", packSizeId: "p", qty: 3 }] })));
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${TODAY}`), plan(TODAY))); // cutoff passed
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${d}x`), plan(d))); // wrong id
    await assertFails(setDoc(doc(db(CUST2), `businesses/b1/plans/c1_${plusDays(4)}`), plan(plusDays(4)))); // not CUST2's record
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${plusDays(5)}`), plan(plusDays(5), { items: [] })));
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${plusDays(5)}`), plan(plusDays(5), { schedule: { kind: "hourly" } })));
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${plusDays(5)}`), plan(plusDays(5), { price: 1 })));
    await assertSucceeds(deleteDoc(doc(db(CUST), `businesses/b1/plans/c1_${d}`)));
    // History: a plan the owner wrote is never deleted by the customer.
    await admin((s) => setDoc(doc(s, `businesses/b1/plans/c1_${plusDays(6)}`), plan(plusDays(6), { by: "owner" })));
    await assertFails(deleteDoc(doc(db(CUST), `businesses/b1/plans/c1_${plusDays(6)}`)));
    await profile({ cutoffMin: 0, cutoffApplies: "nightBefore" });
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/plans/c1_${plusDays(1)}`), plan(plusDays(1))));
  });

  const order = (date: string, extra: Record<string, unknown> = {}) => ({
    businessId: "b1", date, customerId: "c1", customerUid: CUST, itemId: "ghee", packSizeId: "g500", packs: 1, createdAt: serverTimestamp(), ...extra,
  });
  it("one-time orders: own record, deterministic id, 1-20 packs, before the cutoff", async () => {
    const d = plusDays(4);
    const path = `businesses/b1/oneTimeOrders/${d}_c1_ghee_g500`;
    await assertSucceeds(setDoc(doc(db(CUST), path), order(d)));
    await assertSucceeds(setDoc(doc(db(CUST), path), order(d, { packs: 2 })));
    await assertFails(setDoc(doc(db(CUST), path), order(d, { packs: 21 })));
    await assertFails(setDoc(doc(db(CUST), path), order(d, { packs: 0 })));
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/oneTimeOrders/${TODAY}_c1_ghee_g500`), order(TODAY))); // closed
    await assertFails(setDoc(doc(db(CUST2), path), order(d, { customerUid: CUST2 }))); // c1 is not CUST2's customer
    await assertFails(getDoc(doc(db(CUST2), path)));
    await assertSucceeds(getDoc(doc(db(OWNER), path)));
    await assertSucceeds(deleteDoc(doc(db(CUST), path)));
  });

  it("purchase costs: owner only, checked shape, never staff, customers or other vendors", async () => {
    const cost = (extra: Record<string, unknown> = {}) => ({ businessId: "b1", itemId: "curd", per: "pack", amount: 2600, packSizeId: "p400", updatedAt: serverTimestamp(), ...extra });
    const path = "businesses/b1/itemCosts/curd";
    await assertSucceeds(setDoc(doc(db(OWNER), path), cost()));
    await assertSucceeds(setDoc(doc(db(OWNER), path), cost({ per: "unit", amount: 6500, packSizeId: null })));
    await assertFails(setDoc(doc(db(OWNER), path), cost({ amount: 0 })));
    await assertFails(setDoc(doc(db(OWNER), path), cost({ amount: 26.5 })));
    await assertFails(setDoc(doc(db(OWNER), path), cost({ per: "kg" })));
    await assertFails(setDoc(doc(db(OWNER), path), cost({ itemId: "milk" }))); // id must match
    await assertFails(setDoc(doc(db(OWNER), path), cost({ businessId: "b2" })));
    await assertFails(setDoc(doc(db(OWNER), path), cost({ secret: 1 })));
    await assertFails(setDoc(doc(db(OWNER2), path), cost())); // another vendor
    await assertFails(setDoc(doc(db(STAFF), path), cost()));
    await assertFails(setDoc(doc(db(CUST), path), cost()));
    await assertSucceeds(getDoc(doc(db(OWNER), path)));
    for (const who of [STAFF, CUST, OWNER2]) {
      await assertFails(getDoc(doc(db(who), path)));
      await assertFails(getDocs(collection(db(who), "businesses/b1/itemCosts")));
    }
    // The profit figures live in the owner-only daily summary, so they are unreadable by staff and customers too.
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/dailySummaries/2026-12-24"), { businessId: "b1", date: "2026-12-24", counts: {}, profit: { earnedPaise: 1, costPaise: 1, uncostedPaise: 0, byItem: [] } }));
    for (const who of [STAFF, CUST, OWNER2]) await assertFails(getDoc(doc(db(who), "businesses/b1/dailySummaries/2026-12-24")));
    await assertSucceeds(deleteDoc(doc(db(OWNER), path)));
    await assertFails(deleteDoc(doc(db(OWNER2), "businesses/b1/itemCosts/milk")));
  });

  it("holidays: the owner manages them, a linked customer reads them, other vendors cannot", async () => {
    const h = { businessId: "b1", date: plusDays(5), itemId: null, kind: "holiday" };
    await assertSucceeds(setDoc(doc(db(OWNER), `businesses/b1/holidays/${plusDays(5)}_all`), h));
    await assertSucceeds(getDocs(query(collection(db(CUST), "businesses/b1/holidays"), where("date", ">=", TODAY))));
    await assertFails(setDoc(doc(db(CUST), `businesses/b1/holidays/${plusDays(6)}_all`), { ...h, date: plusDays(6) }));
    await assertFails(getDocs(collection(db(OWNER2), "businesses/b1/holidays")));
    await assertFails(setDoc(doc(db(OWNER), `businesses/b2/holidays/x`), { ...h, businessId: "b2" }));
  });

  describe("offers", () => {
    const offer = (extra: Record<string, unknown> = {}) => ({
      businessId: "b1", title: "Chhas", message: "Fresh", offerText: "₹25", color: "amber", icon: "megaphone", itemId: null, packSizeId: null,
      validTill: plusDays(5), audience: { kind: "all" }, startsAt: Timestamp.fromMillis(Date.now() - HOUR), reach: 2, createdAt: serverTimestamp(), ...extra,
    });
    const future = () => Timestamp.fromMillis(Date.now() + 2 * 24 * HOUR);
    const view = (extra: Record<string, unknown> = {}) => ({ businessId: "b1", offerId: "o1", customerId: "c1", customerUid: CUST, ordered: false, seenAt: serverTimestamp(), ...extra });
    const started = (ts: Timestamp) => query(collection(db(CUST), "businesses/b1/offers"), where("startsAt", "<=", ts));

    it("only the owner writes offers, with valid fields and only in their own business", async () => {
      await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/offers/o1"), offer()));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o2"), offer({ title: "" })));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o2"), offer({ color: "pink" })));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o2"), offer({ audience: { kind: "everyone" } })));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o2"), offer({ audience: { kind: "items", itemIds: ["i1"] } }))); // retired
      await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/offers/o4"), offer({ audience: { kind: "customers", customerIds: ["c1", "c2"] } })));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o5"), offer({ audience: { kind: "customers", customerIds: Array.from({ length: 201 }, (_, i) => `c${i}`) } })));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o5"), offer({ audience: { kind: "customers", customerIds: "c1" } })));
      await assertSucceeds(deleteDoc(doc(db(OWNER), "businesses/b1/offers/o4")));
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o2"), offer({ validTill: "tomorrow" })));
      await assertFails(setDoc(doc(db(OWNER2), "businesses/b1/offers/o2"), offer())); // another vendor
      await assertFails(setDoc(doc(db(OWNER), "businesses/b2/offers/o2"), offer({ businessId: "b2" }))); // not their business
      await assertFails(setDoc(doc(db(OWNER), "businesses/b1/offers/o2"), offer({ businessId: "b2" })));
      await assertFails(setDoc(doc(db(CUST), "businesses/b1/offers/o3"), offer()));
      await assertSucceeds(deleteDoc(doc(db(OWNER), "businesses/b1/offers/o1")));
    });
    it("a linked customer reads started offers only; scheduled ones stay hidden until startsAt", async () => {
      await admin(async (s) => {
        await setDoc(doc(s, "businesses/b1/offers/live"), offer());
        await setDoc(doc(s, "businesses/b1/offers/later"), offer({ startsAt: future() }));
      });
      await assertSucceeds(getDoc(doc(db(CUST), "businesses/b1/offers/live")));
      await assertFails(getDoc(doc(db(CUST), "businesses/b1/offers/later")));
      await assertSucceeds(getDocs(started(Timestamp.fromMillis(Date.now() - 60_000))));
      await assertFails(getDocs(query(collection(db(CUST), "businesses/b1/offers")))); // must filter on startsAt
      await assertFails(getDocs(started(future()))); // a query that could include scheduled offers
      await assertFails(getDoc(doc(db(null), "businesses/b1/offers/live")));
      await assertFails(getDoc(doc(db(OWNER2), "businesses/b1/offers/live")));
    });
    it("views: one per customer per offer for themselves; ordered flips once; the owner reads and counts", async () => {
      await admin((s) => setDoc(doc(s, "businesses/b1/offers/o1"), offer()));
      const path = "businesses/b1/offers/o1/views/c1";
      await assertSucceeds(setDoc(doc(db(CUST), path), view()));
      await assertFails(setDoc(doc(db(CUST), path), view())); // seenAt cannot be rewritten
      await assertFails(setDoc(doc(db(CUST2), "businesses/b1/offers/o1/views/c1"), view({ customerUid: CUST2 }))); // c1 is not CUST2's customer
      await assertFails(setDoc(doc(db(CUST2), "businesses/b1/offers/o1/views/c2"), view({ customerId: "c2" }))); // uid mismatch
      await assertFails(updateDoc(doc(db(CUST), path), { ordered: true })); // needs orderedAt = server time
      await assertSucceeds(updateDoc(doc(db(CUST), path), { ordered: true, orderedAt: serverTimestamp() }));
      await assertFails(updateDoc(doc(db(CUST), path), { ordered: false, orderedAt: serverTimestamp() }));
      await assertFails(getDoc(doc(db(CUST2), path)));
      await assertSucceeds(getDocs(collection(db(OWNER), "businesses/b1/offers/o1/views")));
      await assertFails(getDocs(collection(db(OWNER2), "businesses/b1/offers/o1/views")));
    });
    it("a view of an offer that has not started is refused", async () => {
      await admin((s) => setDoc(doc(s, "businesses/b1/offers/o1"), offer({ startsAt: future() })));
      await assertFails(setDoc(doc(db(CUST), "businesses/b1/offers/o1/views/c1"), view()));
    });
  });

  describe("Not received", () => {
    const cid = `${TODAY}_c1`;
    const complaint = (extra: Record<string, unknown> = {}) => ({
      businessId: "b1", customerId: "c1", customerUid: CUST, customerName: "Mr. Patil", date: TODAY, reason: "Not delivered", note: null, status: "open", createdAt: serverTimestamp(), ...extra,
    });
    beforeEach(() => admin((s) => setDoc(doc(s, `businesses/b1/deliveries/${cid}`), { businessId: "b1", customerId: "c1", customerUid: CUST, areaId: "a1", date: TODAY, status: "delivered" })));

    it("a customer sends one per delivery day for their own record, never for another day or the future", async () => {
      await assertSucceeds(setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint()));
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint({ note: "again" }))); // create-only
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${plusDays(1)}_c1`), complaint({ date: plusDays(1) }))); // future, no delivery
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${istDay(Date.now() - 40 * 24 * HOUR)}_c1`), complaint({ date: istDay(Date.now() - 40 * 24 * HOUR) }))); // too old
      await assertFails(setDoc(doc(db(CUST2), `businesses/b1/complaints/${cid}x`), complaint({ customerUid: CUST2 })));
      await assertFails(updateDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), { status: "resolved" }));
    });
    it("validates reason, status and size", async () => {
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint({ reason: "Rude driver" })));
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint({ status: "resolved" })));
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint({ note: "x".repeat(201) })));
      await assertFails(setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint({ businessId: "b2" })));
    });
    it("the owner credits the day once: complaint, ledger entry credit_{id} and amounts agree in one batch", async () => {
      await setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint());
      await assertSucceeds(getDoc(doc(db(OWNER), `businesses/b1/complaints/${cid}`)));
      await assertFails(getDoc(doc(db(CUST2), `businesses/b1/complaints/${cid}`)));
      const entry = (amountPaise: number) => ({ businessId: "b1", customerId: "c1", customerUid: CUST, type: "adjustment", amountPaise, period: TODAY.slice(0, 7), complaintId: cid, createdBy: OWNER });
      const resolved = (creditedPaise: number) => ({ status: "resolved", resolution: "credited", creditedPaise, ledgerEntryId: `credit_${cid}`, decidedBy: OWNER });
      const lock = (b: ReturnType<typeof writeBatch>) => b.update(doc(db(OWNER), `businesses/b1/deliveries/${cid}`), { creditId: cid });
      // Wrong amounts, or a credit without its ledger entry, fail whole.
      let b = writeBatch(db(OWNER));
      b.update(doc(db(OWNER), `businesses/b1/complaints/${cid}`), resolved(6000));
      b.set(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), entry(-5000));
      lock(b);
      await assertFails(b.commit());
      // Without freezing the delivery (creditId) in the same batch, the credit is refused (LATER 36c).
      b = writeBatch(db(OWNER));
      b.update(doc(db(OWNER), `businesses/b1/complaints/${cid}`), resolved(6000));
      b.set(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), entry(-6000));
      await assertFails(b.commit());
      await assertFails(updateDoc(doc(db(OWNER), `businesses/b1/complaints/${cid}`), resolved(6000)));
      await assertFails(setDoc(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), entry(-6000))); // complaint not resolved in the same batch
      await assertFails(setDoc(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), entry(6000))); // not a credit
      b = writeBatch(db(OWNER));
      b.update(doc(db(OWNER), `businesses/b1/complaints/${cid}`), resolved(6000));
      b.set(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), entry(-6000));
      lock(b);
      await assertSucceeds(b.commit());
      // A second credit (replay or another device) fails: the complaint is no longer open and the entry exists.
      b = writeBatch(db(OWNER));
      b.update(doc(db(OWNER), `businesses/b1/complaints/${cid}`), resolved(6000));
      b.set(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), entry(-6000));
      await assertFails(b.commit());
      await assertFails(updateDoc(doc(db(OWNER), `businesses/b1/complaints/${cid}`), { resolution: "dismissed" }));
      // The credited day is frozen: not delivered, partial lines or removing the stamp would credit it twice.
      const day = doc(db(OWNER), `businesses/b1/deliveries/${cid}`);
      await assertFails(updateDoc(day, { status: "notDelivered", reason: "Door locked" }));
      await assertFails(updateDoc(day, { lines: [] }));
      await assertFails(updateDoc(day, { creditId: null }));
      await assertSucceeds(updateDoc(day, { note: "called the customer" }));
    });
    it("a day that is not billed (not delivered) cannot be credited", async () => {
      await admin((s) => updateDoc(doc(s, `businesses/b1/deliveries/${cid}`), { status: "notDelivered" }));
      await setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint());
      const b = writeBatch(db(OWNER));
      b.update(doc(db(OWNER), `businesses/b1/complaints/${cid}`), { status: "resolved", resolution: "credited", creditedPaise: 6000, ledgerEntryId: `credit_${cid}`, decidedBy: OWNER });
      b.set(doc(db(OWNER), `businesses/b1/ledger/credit_${cid}`), { businessId: "b1", customerId: "c1", customerUid: CUST, type: "adjustment", amountPaise: -6000, period: TODAY.slice(0, 7), complaintId: cid, createdBy: OWNER });
      b.update(doc(db(OWNER), `businesses/b1/deliveries/${cid}`), { creditId: cid });
      await assertFails(b.commit());
    });
    it("the owner can close a complaint without money; another vendor cannot touch it", async () => {
      await setDoc(doc(db(CUST), `businesses/b1/complaints/${cid}`), complaint());
      await assertFails(updateDoc(doc(db(OWNER2), `businesses/b1/complaints/${cid}`), { status: "resolved", resolution: "dismissed", decidedBy: OWNER2 }));
      await assertFails(updateDoc(doc(db(OWNER), `businesses/b1/complaints/${cid}`), { status: "resolved", resolution: "credited", decidedBy: OWNER })); // credit needs an amount and entry
      await assertSucceeds(updateDoc(doc(db(OWNER), `businesses/b1/complaints/${cid}`), { status: "resolved", resolution: "dismissed", decidedBy: OWNER }));
    });
  });
});

describe("Phase 3 Step 1: one customer, several vendors", () => {
  // CUST is customer c1 at b1 and customer c7 at b2. CUST3 is another customer of b2 only.
  const CUST3 = "cust3";
  const plusDays = (n: number) => istDay(Date.now() + n * 24 * HOUR);
  const FROM = plusDays(3);
  const TO = plusDays(8);
  const pause = (bid: string, customerId: string, extra: Record<string, unknown> = {}) => ({
    businessId: bid, customerId, customerUid: CUST, from: FROM, to: TO, by: "customer", createdAt: serverTimestamp(), ...extra,
  });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const s = ctx.firestore() as unknown as Firestore;
      const put = (path: string, data: Record<string, unknown>) => setDoc(doc(s, path), data);
      await put(`users/${CUST}/links/b2`, { businessId: "b2", customerId: "c7", businessName: "Vendor b2" });
      await put(`users/${CUST3}/links/b2`, { businessId: "b2", customerId: "c8", businessName: "Vendor b2" });
      await put("businesses/b2/customers/c7", { businessId: "b2", name: "Mr. Patil", linkedUid: CUST, areaId: "a1", duePaise: 42000 });
      await put("businesses/b2/customers/c8", { businessId: "b2", name: "Mrs. Rao", linkedUid: CUST3, areaId: "a1" });
      await put("businesses/b2/deliveries/k1", { businessId: "b2", customerId: "c7", customerUid: CUST, areaId: "a1", date: TODAY, status: "delivered", lines: [] });
      await put("businesses/b2/deliveries/k2", { businessId: "b2", customerId: "c8", customerUid: CUST3, areaId: "a1", date: TODAY, status: "pending", lines: [] });
      await put("businesses/b2/ledger/open_c7_1", { businessId: "b2", customerId: "c7", customerUid: CUST, type: "openingDue", amountPaise: 42000, createdBy: OWNER2 });
      await put("businesses/b2/bills/c7_2026-11", { businessId: "b2", customerId: "c7", customerUid: CUST, totalPaise: 21000 });
      await put("businesses/b2/plans/c7_2026-12-01", { businessId: "b2", customerId: "c7", customerUid: CUST, effectiveFrom: "2026-12-01", schedule: { kind: "daily" }, items: [] });
      await put("businesses/b2/pauses/old_c7", { businessId: "b2", customerId: "c7", customerUid: CUST, from: "2026-11-01", to: "2026-11-03", by: "customer" });
      await put("businesses/b1/pauses/old_c1", { businessId: "b1", customerId: "c1", customerUid: CUST, from: "2026-11-01", to: "2026-11-03", by: "customer" });
    });
  });

  it("the customer reads their own records at each vendor, by path", async () => {
    const c = db(CUST);
    for (const p of ["b1/deliveries/d1", "b1/ledger/open_c1_1", "b1/customers/c1", "b1/pauses/old_c1", "b2/deliveries/k1", "b2/ledger/open_c7_1", "b2/bills/c7_2026-11", "b2/customers/c7", "b2/plans/c7_2026-12-01", "b2/pauses/old_c7", "b2/public/profile", "b2/items/milk", "b2/rates/r1"]) {
      await assertSucceeds(getDoc(doc(c, `businesses/${p}`)));
    }
    // Never another customer's record at either vendor, nor a vendor's costs or business doc.
    for (const p of ["b1/deliveries/d2", "b1/customers/c2", "b2/deliveries/k2", "b2/customers/c8", "b2/deliveries/x1", "b2/itemCosts/milk", "b2", "b2/areas/a1"]) {
      await assertFails(getDoc(doc(c, `businesses/${p}`)));
    }
  });

  it("one collection-group query returns only the customer's own docs, from every vendor they are linked to", async () => {
    const snap = await assertSucceeds(getDocs(query(collectionGroup(db(CUST), "deliveries"), where("customerUid", "==", CUST))));
    const got = snap.docs.map((d) => `${d.ref.parent.parent!.id}/${d.id}`).sort();
    if (got.join() !== "b1/d1,b2/k1") throw new Error(`unexpected deliveries ${got.join()}`);
    await assertFails(getDocs(query(collectionGroup(db(CUST), "deliveries"), where("customerUid", "==", CUST3))));
    await assertFails(getDocs(query(collectionGroup(db(CUST), "deliveries"), where("businessId", "==", "b2"))));
  });

  it("no vendor sees what another vendor holds about the shared customer", async () => {
    const o1 = db(OWNER);
    for (const p of ["b2/customers/c7", "b2/deliveries/k1", "b2/ledger/open_c7_1", "b2/bills/c7_2026-11", "b2/plans/c7_2026-12-01", "b2/pauses/old_c7"]) {
      await assertFails(getDoc(doc(o1, `businesses/${p}`)));
    }
    for (const p of ["b1/customers/c1", "b1/deliveries/d1", "b1/ledger/open_c1_1", "b1/pauses/old_c1"]) {
      await assertFails(getDoc(doc(db(OWNER2), `businesses/${p}`)));
    }
    // Not through the customer's uid either: collection-group queries and the customer's own links stay closed to owners.
    await assertFails(getDocs(query(collectionGroup(o1, "deliveries"), where("customerUid", "==", CUST))));
    await assertFails(getDocs(query(collectionGroup(o1, "ledger"), where("customerUid", "==", CUST))));
    await assertFails(getDocs(query(collectionGroup(o1, "pauses"), where("customerUid", "==", CUST))));
    await assertFails(getDoc(doc(o1, `users/${CUST}/links/b2`)));
    await assertFails(getDocs(collection(o1, `users/${CUST}/links`)));
    await assertFails(getDoc(doc(o1, `users/${CUST}`)));
    // Staff of b1 see nothing at b2.
    await assertFails(getDoc(doc(db(STAFF), "businesses/b2/deliveries/k1")));
    await assertFails(getDocs(query(collection(db(STAFF), "businesses/b2/deliveries"), where("areaId", "==", "a1"))));
  });

  it("no vendor can write into another vendor's records or links for the shared customer", async () => {
    const o1 = db(OWNER);
    await assertFails(setDoc(doc(o1, "businesses/b2/pauses/x"), { ...pause("b2", "c7"), by: "owner" }));
    await assertFails(updateDoc(doc(o1, "businesses/b2/customers/c7"), { duePaise: 0 }));
    await assertFails(setDoc(doc(o1, "businesses/b2/ledger/adj_x"), { businessId: "b2", customerId: "c7", customerUid: CUST, type: "adjustment", amountPaise: -42000, createdBy: OWNER }));
    await assertFails(setDoc(doc(o1, `users/${CUST}/links/b2`), { businessId: "b2", customerId: "c7" }));
    await assertFails(deleteDoc(doc(o1, `users/${CUST}/links/b1`)));
  });

  it("Pause all vendors: one separate pause per vendor, each under that vendor's own rules", async () => {
    const c = db(CUST);
    await assertSucceeds(setDoc(doc(c, `businesses/b1/pauses/c1_${FROM}_${TO}`), pause("b1", "c1")));
    await assertSucceeds(setDoc(doc(c, `businesses/b2/pauses/c7_${FROM}_${TO}`), pause("b2", "c7")));
    // A retry of the same pause is an update: refused, so a pause is never doubled or changed.
    await assertFails(setDoc(doc(c, `businesses/b2/pauses/c7_${FROM}_${TO}`), pause("b2", "c7")));
    // Each vendor's own customer id and business id; never one vendor's id at the other.
    await assertFails(setDoc(doc(c, "businesses/b2/pauses/p_wrong_id"), pause("b2", "c1")));
    await assertFails(setDoc(doc(c, "businesses/b2/pauses/p_wrong_biz"), pause("b1", "c7")));
    await assertFails(setDoc(doc(c, "businesses/b2/pauses/p_other"), pause("b2", "c8")));
    // Not at a vendor they are not linked to, and not for another customer.
    await assertFails(setDoc(doc(c, "businesses/b3/pauses/p"), pause("b3", "c7")));
    await assertFails(setDoc(doc(db(CUST2), "businesses/b2/pauses/p_c2"), { ...pause("b2", "c7"), customerUid: CUST2 }));
    // The 90-day limit applies at every vendor.
    await assertFails(setDoc(doc(c, "businesses/b2/pauses/p_long"), pause("b2", "c7", { to: istDay(Date.now() + (3 + 90) * 24 * HOUR) })));
    await assertSucceeds(setDoc(doc(c, "businesses/b2/pauses/p_90"), pause("b2", "c7", { to: istDay(Date.now() + (3 + 89) * 24 * HOUR) })));
    // The other vendor's owner never sees it.
    await assertFails(getDoc(doc(db(OWNER), `businesses/b2/pauses/c7_${FROM}_${TO}`)));
    await assertSucceeds(getDoc(doc(db(OWNER2), `businesses/b2/pauses/c7_${FROM}_${TO}`)));
  });

  it("each vendor's cutoff is its own: closed at one vendor, still open at the other", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, "businesses/b1/public/profile"), { businessId: "b1", name: "Vendor b1", cutoffMin: 0, cutoffApplies: "nightBefore" });
      await setDoc(doc(ctx.firestore() as unknown as Firestore, "businesses/b2/public/profile"), { businessId: "b2", name: "Vendor b2", cutoffMin: 23 * 60 + 59, cutoffApplies: "sameDay" });
    });
    const tomorrow = plusDays(1);
    const c = db(CUST);
    await assertFails(setDoc(doc(c, `businesses/b1/pauses/c1_${tomorrow}`), pause("b1", "c1", { from: tomorrow, to: tomorrow })));
    await assertSucceeds(setDoc(doc(c, `businesses/b2/pauses/c7_${tomorrow}`), pause("b2", "c7", { from: tomorrow, to: tomorrow })));
  });
});

describe("Phase 3 Step 2: helpers, takeover, change history", () => {
  const logEntry = (by: string, role: "owner" | "staff", extra: Record<string, unknown> = {}) => ({
    businessId: "b1", date: TODAY, kind: "mark", by, byName: role === "owner" ? "Sharma" : "Ramesh", role, at: now(),
    deliveryId: `${TODAY}_c1`, customerName: "Mr. Patil", spot: "A-104", areaId: "a1", status: "delivered", reason: null, note: null, ...extra,
  });
  const asAdmin = (fn: (s: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (ctx) => void (await fn(ctx.firestore() as unknown as Firestore)));

  it("a mark and its history record are written together by the person who made it", async () => {
    const s = db(STAFF);
    const batch = writeBatch(s);
    batch.update(doc(s, "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF, markedAt: now() });
    batch.set(doc(s, "businesses/b1/deliveryLog/l1"), logEntry(STAFF, "staff"));
    await assertSucceeds(batch.commit());
    const o = db(OWNER);
    await assertSucceeds(setDoc(doc(o, "businesses/b1/deliveryLog/l2"), logEntry(OWNER, "owner")));
    await assertSucceeds(setDoc(doc(o, "businesses/b1/deliveryLog/l3"), { businessId: "b1", date: TODAY, kind: "bulk", by: OWNER, byName: "Sharma", role: "owner", at: now(), count: 40, status: "delivered" }));
  });

  it("history cannot be forged, edited or deleted", async () => {
    const s = db(STAFF);
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f1"), logEntry(OWNER, "staff")));            // someone else's uid
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f2"), logEntry(STAFF, "owner")));            // staff claiming to be the owner
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f3"), logEntry(STAFF, "staff", { areaId: "a2" }))); // not their area
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f4"), logEntry(STAFF, "staff", { kind: "bulk" }))); // staff write marks only
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f5"), logEntry(STAFF, "staff", { extra: 1 })));    // unknown field
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f6"), logEntry(STAFF, "staff", { businessId: "b2" })));
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f7"), logEntry(STAFF, "staff", { at: Timestamp.fromMillis(Date.now() + 3_600_000) })));
    await assertFails(setDoc(doc(s, "businesses/b1/deliveryLog/f8"), logEntry(STAFF, "staff", { reason: "anything" })));
    await assertFails(setDoc(doc(db(STAFF_OFF), "businesses/b1/deliveryLog/f9"), logEntry(STAFF_OFF, "staff")));
    await assertSucceeds(setDoc(doc(s, "businesses/b1/deliveryLog/ok"), logEntry(STAFF, "staff")));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveryLog/ok"), { status: "pending" }));
    await assertFails(deleteDoc(doc(s, "businesses/b1/deliveryLog/ok")));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/deliveryLog/ok"), { status: "pending" }));
    await assertFails(deleteDoc(doc(db(OWNER), "businesses/b1/deliveryLog/ok")));
    // Another vendor's owner can neither write into nor read this vendor's history.
    await assertFails(setDoc(doc(db(OWNER2), "businesses/b1/deliveryLog/x"), logEntry(OWNER2, "owner")));
  });

  it("only the owner reads the history: not staff (their own or anyone's), not customers, not another vendor", async () => {
    await asAdmin((s) => setDoc(doc(s, "businesses/b1/deliveryLog/h1"), logEntry(STAFF, "staff")));
    await assertSucceeds(getDoc(doc(db(OWNER), "businesses/b1/deliveryLog/h1")));
    await assertSucceeds(getDocs(query(collection(db(OWNER), "businesses/b1/deliveryLog"), where("date", "==", TODAY))));
    await assertFails(getDoc(doc(db(STAFF), "businesses/b1/deliveryLog/h1")));
    await assertFails(getDocs(query(collection(db(STAFF), "businesses/b1/deliveryLog"), where("date", "==", TODAY))));
    await assertFails(getDoc(doc(db(CUST), "businesses/b1/deliveryLog/h1")));
    await assertFails(getDoc(doc(db(OWNER2), "businesses/b1/deliveryLog/h1")));
    // Helpers cannot read each other's member docs (names).
    await assertFails(getDoc(doc(db(STAFF), `businesses/b1/members/${STAFF_OFF}`)));
    await assertFails(getDocs(collection(db(STAFF), "businesses/b1/members")));
  });

  it("route takeover: the helper is stopped for that day only; the owner marks; giving back restores", async () => {
    const own = db(OWNER);
    await assertSucceeds(updateDoc(doc(own, `businesses/b1/members/${STAFF}`), { takeoverDate: TODAY }));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF, markedAt: now() }));
    // Another day (a late offline sync for yesterday) is not affected.
    await assertSucceeds(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d4"), { status: "delivered", markedBy: STAFF, markedAt: Timestamp.fromMillis(LATE) }));
    await assertSucceeds(updateDoc(doc(own, "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: OWNER, markedAt: now() }));
    // The helper still reads the route (and sees the owner's mark) but cannot undo it.
    await assertSucceeds(getDoc(doc(db(STAFF), "businesses/b1/deliveries/d1")));
    await assertFails(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d1"), { status: "pending", markedBy: STAFF, markedAt: now() }));
    // Giving the route back lets them mark again (the owner puts the delivery back to pending first).
    await assertSucceeds(updateDoc(doc(own, `businesses/b1/members/${STAFF}`), { takeoverDate: null }));
    await assertSucceeds(updateDoc(doc(own, "businesses/b1/deliveries/d1"), { status: "pending", markedBy: OWNER, markedAt: now() }));
    await assertSucceeds(updateDoc(doc(db(STAFF), "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF, markedAt: now() }));
  });

  it("a helper cannot lift their own takeover or change their route; another vendor's owner cannot touch helpers", async () => {
    await asAdmin((s) => updateDoc(doc(s, `businesses/b1/members/${STAFF}`), { takeoverDate: TODAY }));
    await assertFails(updateDoc(doc(db(STAFF), `businesses/b1/members/${STAFF}`), { takeoverDate: null }));
    await assertFails(updateDoc(doc(db(STAFF), `businesses/b1/members/${STAFF}`), { areaIds: ["a1", "a2"] }));
    await assertFails(updateDoc(doc(db(OWNER2), `businesses/b1/members/${STAFF}`), { areaIds: [] }));
    await assertSucceeds(updateDoc(doc(db(OWNER), `businesses/b1/members/${STAFF}`), { areaIds: ["a2", "a1"] }));
  });

  it("per-helper invite codes: single use and revocable by the owner; staff still never read customers or dues", async () => {
    await asAdmin((s) => setDoc(doc(s, "joinCodes/777777"), {
      businessId: "b1", businessName: "Vendor b1", kind: "staff", customerId: null, active: true, createdBy: OWNER, areas: [],
      inviteId: "inv1", helperName: "Ramesh", expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
    }));
    const req = { businessId: "b1", uid: "newhelper", code: "777777", kind: "staff", customerId: null, name: "Ramesh", areaId: null, wingId: null, flat: null, houseNo: null, status: "pending", createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db("newhelper"), "businesses/b1/joinRequests/newhelper"), req));
    // The owner approves and closes the code in one batch; nobody can use it again.
    const o = db(OWNER);
    const batch = writeBatch(o);
    batch.update(doc(o, "businesses/b1/joinRequests/newhelper"), { status: "approved", customerId: null, decidedAt: serverTimestamp(), decidedBy: OWNER });
    batch.set(doc(o, "businesses/b1/members/newhelper"), { businessId: "b1", uid: "newhelper", role: "staff", status: "active", areaIds: ["a1"], name: "Ramesh" });
    batch.update(doc(o, "joinCodes/777777"), { active: false });
    await assertSucceeds(batch.commit());
    await assertFails(setDoc(doc(db("second"), "businesses/b1/joinRequests/second"), { ...req, uid: "second" }));
    // Another vendor's owner cannot revoke it; the helper cannot reopen it.
    await assertFails(updateDoc(doc(db(OWNER2), "joinCodes/777777"), { active: false }));
    await assertFails(updateDoc(doc(db("newhelper"), "joinCodes/777777"), { active: true }));
    const h = db("newhelper");
    await assertFails(getDoc(doc(h, "businesses/b1/customers/c1")));
    await assertFails(getDoc(doc(h, "businesses/b1/ledger/open_c1_1")));
    await assertFails(getDoc(doc(h, "businesses/b1/bills/c1_2026-11")));
  });
});

describe("import is create-only (Phase 3 Step 5 review)", () => {
  const imported = (over: Record<string, unknown> = {}) => ({
    businessId: "b1", name: "Mr. Kale", phone: null, areaId: "a1", wingId: null, flat: "101", houseNo: null, address: null,
    status: "active", source: "import", createdAt: serverTimestamp(), ...over,
  });
  const openDue = (cid: string) => ({ businessId: "b1", customerId: cid, type: "openingDue", amountPaise: 50000, period: "before", note: "Imported opening due", createdBy: OWNER, createdAt: serverTimestamp() });

  it("a new imported customer with plan and opening due goes in as one batch", async () => {
    const o = db(OWNER);
    const b = writeBatch(o);
    b.set(doc(o, "businesses/b1/customers/imp_a1~~101"), imported());
    b.set(doc(o, "businesses/b1/plans/imp_a1~~101_2026-12-22"), { businessId: "b1", customerId: "imp_a1~~101", effectiveFrom: "2026-12-22", schedule: { kind: "daily" }, items: [] });
    b.set(doc(o, "businesses/b1/ledger/open_imp_a1~~101_1"), openDue("imp_a1~~101"));
    b.update(doc(o, "businesses/b1/customers/imp_a1~~101"), { "dues.debits.before": 50000, duePaise: 50000, dueSince: "0000-00" });
    await assertSucceeds(b.commit());
  });

  it("a second import of the same row (another device or tab) cannot overwrite the customer or its due", async () => {
    const o = db(OWNER);
    await assertSucceeds(setDoc(doc(o, "businesses/b1/customers/imp_a1~~102"), imported({ flat: "102" })));
    await assertSucceeds(updateDoc(doc(o, "businesses/b1/customers/imp_a1~~102"), { name: "Mr. Kale (edited)", duePaise: 1000 }));
    // Whole-doc overwrite: carries a new createdAt, refused (with or without dues in the batch).
    await assertFails(setDoc(doc(o, "businesses/b1/customers/imp_a1~~102"), imported({ flat: "102" })));
    const b = writeBatch(o);
    b.set(doc(o, "businesses/b1/customers/imp_a1~~102"), imported({ flat: "102" }));
    b.set(doc(o, "businesses/b1/ledger/open_imp_a1~~102_1"), openDue("imp_a1~~102"));
    await assertFails(b.commit());
    // An older customer without createdAt cannot be overwritten either (createdAt would be added).
    await assertFails(setDoc(doc(o, "businesses/b1/customers/c9"), imported({ name: "Mrs. Nair" })));
    // The opening-due entry itself is create-only.
    await assertSucceeds(setDoc(doc(o, "businesses/b1/ledger/open_imp_a1~~102_1"), openDue("imp_a1~~102")));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/open_imp_a1~~102_1"), { ...openDue("imp_a1~~102"), amountPaise: 1 }));
  });

  it("ordinary edits still work; createdAt and source never change", async () => {
    const o = db(OWNER);
    await assertSucceeds(setDoc(doc(o, "businesses/b1/customers/imp_a1~~103"), imported({ flat: "103" })));
    const ref = doc(o, "businesses/b1/customers/imp_a1~~103");
    await assertSucceeds(updateDoc(ref, { name: "New name", phone: "9876543210", flat: "103A" }));
    await assertSucceeds(updateDoc(ref, { status: "removed" }));
    await assertSucceeds(updateDoc(ref, { linkedUid: "someone" }));
    await assertFails(updateDoc(ref, { source: "manual" }));
    await assertFails(updateDoc(ref, { createdAt: serverTimestamp() }));
    // A restore of the same doc (same createdAt and source) is allowed.
    const same = (await getDoc(ref)).data()!;
    await assertSucceeds(setDoc(ref, { ...same, name: "Restored name" }));
    // Another vendor can never write it.
    await assertFails(setDoc(doc(db(OWNER2), "businesses/b1/customers/imp_a1~~104"), imported({ flat: "104" })));
    await assertFails(setDoc(doc(db(OWNER2), "businesses/b1/customers/imp_a1~~105"), imported({ flat: "105", businessId: "b2" })));
  });
});

// Phase 3 Step 9 (final review): negative tests for gaps found when checking every rule against its tests.
describe("Phase 3 Step 9: what nobody may do", () => {
  const asAdmin = (fn: (s: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (ctx) => void (await fn(ctx.firestore() as unknown as Firestore)));
  beforeEach(() => asAdmin(async (s) => {
    await setDoc(doc(s, "businesses/b1/deliveryLog/l1"), { businessId: "b1", date: TODAY, kind: "mark", by: STAFF, byName: "Ramesh", role: "staff", at: now(), areaId: "a1", status: "delivered" });
    await setDoc(doc(s, "businesses/b1/offers/o1"), { businessId: "b1", title: "Chhas", message: "", color: "amber", icon: "tag", startsAt: Timestamp.fromMillis(Date.now() - HOUR), validTill: TODAY, audience: { kind: "all" }, reach: 1 });
    await setDoc(doc(s, "businesses/b2/offers/z1"), { businessId: "b2", title: "Ghee", message: "", color: "green", icon: "gift", startsAt: Timestamp.fromMillis(Date.now() - HOUR), validTill: TODAY, audience: { kind: "all" }, reach: 1 });
    await setDoc(doc(s, "businesses/b1/joinRequests/someone"), { businessId: "b1", uid: "someone", code: "482913", kind: "customer", customerId: null, name: "Someone", status: "pending" });
  }));

  it("staff never create, delete or reprice a delivery, and never read money, requests, summaries, offers or history", async () => {
    const s = db(STAFF);
    await assertFails(setDoc(doc(s, `businesses/b1/deliveries/${TODAY}_c9`), { businessId: "b1", date: TODAY, customerId: "c9", areaId: "a1", status: "pending" }));
    await assertFails(deleteDoc(doc(s, "businesses/b1/deliveries/d1")));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { lines: [] }));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { customerUid: STAFF }));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d2"), { status: "delivered", markedBy: STAFF, markedAt: now() })); // area a2 is not theirs
    await assertFails(setDoc(doc(s, "businesses/b1/ledger/x1"), { businessId: "b1", customerId: "c1", type: "payment", amountPaise: -100, period: TODAY.slice(0, 7), createdBy: STAFF }));
    await assertFails(setDoc(doc(s, "businesses/b1/itemCosts/milk"), { businessId: "b1", itemId: "milk", per: "unit", amount: 1 }));
    await assertFails(setDoc(doc(s, "businesses/b1/offers/s1"), { businessId: "b1", title: "x", message: "", color: "amber", icon: "tag", startsAt: now(), validTill: TODAY, audience: { kind: "all" }, reach: 0 }));
    await assertFails(getDoc(doc(s, "businesses/b1/paymentClaims/p1")));
    await assertFails(getDoc(doc(s, "businesses/b1/joinRequests/someone")));
    await assertFails(getDoc(doc(s, "businesses/b1/dailySummaries/2026-12-22")));
    await assertFails(getDoc(doc(s, "businesses/b1/offers/o1")));
    await assertFails(getDoc(doc(s, "businesses/b1/deliveryLog/l1")));
    await assertFails(getDoc(doc(s, "businesses/b1")));
  });

  it("customers never decide their own money, deliveries or complaints, and never see other records", async () => {
    const c = db(CUST);
    await assertFails(updateDoc(doc(c, "businesses/b1/paymentClaims/p1"), { status: "confirmed", confirmedPaise: 180000, ledgerEntryId: "pay_p1", decidedBy: CUST }));
    await assertFails(setDoc(doc(c, "businesses/b1/ledger/pay_p1"), { businessId: "b1", customerId: "c1", customerUid: CUST, type: "payment", amountPaise: -180000, period: TODAY.slice(0, 7), claimId: "p1", createdBy: CUST }));
    await assertFails(setDoc(doc(c, "businesses/b1/bills/c1_2026-12"), { businessId: "b1", customerId: "c1", customerUid: CUST, month: "2026-12", charges: 100, ledgerEntryId: "bill_c1_2026-12" }));
    await assertFails(updateDoc(doc(c, "businesses/b1/customers/c1"), { duePaise: 0 }));
    await assertFails(updateDoc(doc(c, "businesses/b1/deliveries/d1"), { status: "delivered" }));
    await assertFails(setDoc(doc(c, "businesses/b1/offers/o1"), { businessId: "b1", title: "Free milk", message: "", color: "amber", icon: "tag", startsAt: now(), validTill: TODAY, audience: { kind: "all" }, reach: 0 }));
    await assertFails(getDoc(doc(c, "businesses/b1/customers/c2")));
    await assertFails(getDoc(doc(c, "businesses/b1/deliveryLog/l1")));
    await assertFails(getDoc(doc(c, "businesses/b1/joinRequests/someone")));
    await assertFails(getDoc(doc(c, "businesses/b2/offers/z1"))); // started, but a vendor they are not linked to
    await assertSucceeds(getDoc(doc(c, "businesses/b1/offers/o1")));
    // An offer view only for their own customer record.
    await assertFails(setDoc(doc(c, "businesses/b1/offers/o1/views/c2"), { businessId: "b1", offerId: "o1", customerId: "c2", customerUid: CUST, ordered: false, seenAt: serverTimestamp() }));
  });

  it("a join requester cannot approve, edit or re-point their request; the owner decides once; an approved one stays", async () => {
    const req = (uid: string) => ({ businessId: "b1", uid, code: "482913", kind: "customer", customerId: null, name: "New Customer", areaId: "a1", wingId: null, flat: "B-1", houseNo: null, status: "pending", createdAt: serverTimestamp() });
    const j = db("joiner");
    await assertSucceeds(setDoc(doc(j, "businesses/b1/joinRequests/joiner"), req("joiner")));
    await assertFails(updateDoc(doc(j, "businesses/b1/joinRequests/joiner"), { status: "approved" }));
    await assertFails(updateDoc(doc(j, "businesses/b1/joinRequests/joiner"), { customerId: "c1" }));
    await assertFails(setDoc(doc(j, "businesses/b1/joinRequests/joiner"), { ...req("joiner"), customerId: "c1" }));
    await assertFails(setDoc(doc(j, "businesses/b1/joinRequests/other"), req("other"))); // only under their own uid
    const o = db(OWNER);
    await assertSucceeds(updateDoc(doc(o, "businesses/b1/joinRequests/joiner"), { status: "rejected", decidedBy: OWNER, decidedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(o, "businesses/b1/joinRequests/joiner"), { status: "approved", decidedBy: OWNER })); // decided once
    await assertSucceeds(deleteDoc(doc(j, "businesses/b1/joinRequests/joiner"))); // withdraw a rejected one, ask again
    const j2 = db("joiner2");
    await assertSucceeds(setDoc(doc(j2, "businesses/b1/joinRequests/joiner2"), req("joiner2")));
    await assertFails(updateDoc(doc(db(OWNER2), "businesses/b1/joinRequests/joiner2"), { status: "approved", decidedBy: OWNER2 }));
    await assertSucceeds(updateDoc(doc(o, "businesses/b1/joinRequests/joiner2"), { status: "approved", customerId: "c1", decidedBy: OWNER, decidedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(j2, "businesses/b1/joinRequests/joiner2")));
  });

  it("the owner cannot write money that is not paired: a claim payment or a complaint credit on its own", async () => {
    const o = db(OWNER);
    const base = { businessId: "b1", customerId: "c1", customerUid: CUST, period: TODAY.slice(0, 7), createdBy: OWNER };
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_p1"), { ...base, type: "payment", amountPaise: -180000, claimId: "p1" })); // claim not confirmed
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/credit_nope"), { ...base, type: "adjustment", amountPaise: -500, complaintId: "nope" })); // no complaint
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/pay_x"), { ...base, type: "payment", amountPaise: -100, createdBy: OWNER2 })); // created by someone else
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/zero"), { ...base, type: "adjustment", amountPaise: 0 }));
    await assertFails(setDoc(doc(o, "businesses/b1/ledger/frac"), { ...base, type: "adjustment", amountPaise: 10.5 }));
    await assertFails(updateDoc(doc(o, "businesses/b1/paymentClaims/p1"), { amountPaise: 1 }));
    await assertFails(updateDoc(doc(o, "businesses/b1/paymentClaims/p1"), { status: "confirmed", confirmedPaise: 180000, ledgerEntryId: "pay_p1", decidedBy: OWNER })); // without its entry
    await assertSucceeds(setDoc(doc(o, "businesses/b1/ledger/pay_cash1"), { ...base, type: "payment", amountPaise: -100 })); // a plain cash payment is fine
  });

  it("another vendor's owner reads and writes none of the Phase 3 collections", async () => {
    const o2 = db(OWNER2);
    await assertFails(getDoc(doc(o2, "businesses/b1/deliveryLog/l1")));
    await assertFails(getDoc(doc(o2, "businesses/b1/itemCosts/milk")));
    await assertFails(getDoc(doc(o2, "businesses/b1/dailySummaries/2026-12-22")));
    await assertFails(getDoc(doc(o2, "businesses/b1/offers/o1")));
    await assertFails(getDoc(doc(o2, "businesses/b1/joinRequests/someone")));
    await assertFails(setDoc(doc(o2, "businesses/b1/deliveryLog/x"), { businessId: "b1", date: TODAY, kind: "mark", by: OWNER2, byName: "X", role: "owner", at: now() }));
    await assertFails(setDoc(doc(o2, "businesses/b1/customers/cx"), { businessId: "b1", name: "X", createdAt: now(), source: "manual" }));
    await assertFails(updateDoc(doc(o2, "businesses/b1/members/staff1"), { areaIds: ["a1", "a2"] }));
    await assertFails(getDocs(query(collection(o2, "businesses/b1/deliveries"), where("date", "==", TODAY))));
  });
});

describe("email + password sign-in: only verified identities touch data", () => {
  const PW_OWNER = "pwOwner";
  const PW_STAFF = "pwStaff";
  const password = (email: string, verified: boolean): Token => ({
    email, email_verified: verified, firebase: { sign_in_provider: "password", identities: { email: [email] } },
  });
  const unverified = (uid: string) => db(uid, password(`${uid}@example.com`, false));
  const verified = (uid: string) => db(uid, password(`${uid}@example.com`, true));
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const s = ctx.firestore() as unknown as Firestore;
      await setDoc(doc(s, "businesses/b3"), { businessId: "b3", ownerUid: PW_OWNER, name: "b3" });
      await setDoc(doc(s, `businesses/b3/members/${PW_OWNER}`), { businessId: "b3", uid: PW_OWNER, role: "owner", areaIds: [], status: "active" });
      await setDoc(doc(s, "businesses/b3/customers/k1"), { businessId: "b3", name: "K", areaId: "a1" });
      await setDoc(doc(s, `users/${PW_OWNER}`), { phoneVerified: false });
      await setDoc(doc(s, `businesses/b1/members/${PW_STAFF}`), { businessId: "b1", uid: PW_STAFF, role: "staff", areaIds: ["a1"], status: "active" });
    });
  });

  it("an unverified owner reads and writes nothing, not even their own business or profile", async () => {
    const u = unverified(PW_OWNER);
    await assertFails(getDoc(doc(u, "businesses/b3")));
    await assertFails(getDoc(doc(u, "businesses/b3/customers/k1")));
    await assertFails(setDoc(doc(u, "businesses/b3/items/ghee"), { businessId: "b3", name: "Ghee" }));
    await assertFails(getDoc(doc(u, `users/${PW_OWNER}`)));
    await assertFails(setDoc(doc(u, `users/${PW_OWNER}`), { phoneVerified: false, lastRole: "owner" }));
    await assertFails(getDocs(query(collectionGroup(u, "members"), where("uid", "==", PW_OWNER))));
  });
  it("an unverified user cannot create a business", async () => {
    const u = unverified("pwNew");
    const b = writeBatch(u);
    b.set(doc(u, "businesses/b9"), { businessId: "b9", ownerUid: "pwNew", name: "New" });
    b.set(doc(u, "businesses/b9/members/pwNew"), { businessId: "b9", uid: "pwNew", role: "owner", areaIds: [], status: "active" });
    await assertFails(b.commit());
  });
  it("the same owner, once the email is verified, works as before", async () => {
    const v = verified(PW_OWNER);
    await assertSucceeds(getDoc(doc(v, "businesses/b3")));
    await assertSucceeds(setDoc(doc(v, "businesses/b3/items/ghee"), { businessId: "b3", name: "Ghee" }));
    const n = verified("pwNew");
    const b = writeBatch(n);
    b.set(doc(n, "businesses/b9"), { businessId: "b9", ownerUid: "pwNew", name: "New" });
    b.set(doc(n, "businesses/b9/members/pwNew"), { businessId: "b9", uid: "pwNew", role: "owner", areaIds: [], status: "active" });
    await assertSucceeds(b.commit());
  });
  it("unverified staff cannot see or mark the route; verified staff can", async () => {
    const markedAt = Timestamp.fromMillis(Date.now());
    const mark = { status: "delivered", reason: null, note: null, markedBy: PW_STAFF, markedAt };
    await assertFails(getDocs(query(collection(unverified(PW_STAFF), "businesses/b1/deliveries"), where("areaId", "==", "a1"))));
    await assertFails(updateDoc(doc(unverified(PW_STAFF), "businesses/b1/deliveries/d1"), mark));
    await assertSucceeds(getDocs(query(collection(verified(PW_STAFF), "businesses/b1/deliveries"), where("areaId", "==", "a1"))));
    await assertSucceeds(updateDoc(doc(verified(PW_STAFF), "businesses/b1/deliveries/d1"), mark));
  });
  it("an unverified customer sees none of their records and cannot join or claim a payment", async () => {
    const u = db(CUST, password("cust@example.com", false));
    await assertFails(getDoc(doc(u, "businesses/b1/deliveries/d1")));
    await assertFails(getDoc(doc(u, `users/${CUST}/links/b1`)));
    await assertFails(getDoc(doc(u, "businesses/b1/public/profile")));
    await assertFails(getDoc(doc(unverified("pwJoin"), "joinCodes/482913")));
    await assertFails(
      setDoc(doc(unverified("pwJoin"), "businesses/b1/joinRequests/pwJoin"), {
        businessId: "b1", uid: "pwJoin", code: "482913", kind: "customer", customerId: null, name: "Mrs. Rao",
        areaId: "a1", wingId: null, flat: "C-3", houseNo: null, status: "pending", createdAt: serverTimestamp(),
      }),
    );
    // Once verified, the same person uses the join-code request for the owner to approve (no auto-link by email).
    await assertSucceeds(
      setDoc(doc(verified("pwJoin"), "businesses/b1/joinRequests/pwJoin"), {
        businessId: "b1", uid: "pwJoin", code: "482913", kind: "customer", customerId: null, name: "Mrs. Rao",
        areaId: "a1", wingId: null, flat: "C-3", houseNo: null, status: "pending", createdAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(getDoc(doc(db(CUST, password("cust@example.com", true)), "businesses/b1/deliveries/d1")));
  });
  it("phone OTP users are trusted; other unverified sign-ins are not", async () => {
    await assertSucceeds(getDoc(doc(db("ph", { phone_number: "+919800000009", firebase: { sign_in_provider: "phone" } }), "joinCodes/482913")));
    await assertFails(getDoc(doc(db("anon", { firebase: { sign_in_provider: "anonymous" } }), "joinCodes/482913")));
    await assertFails(getDoc(doc(db("cust", { email: "x@example.com", firebase: { sign_in_provider: "custom" } }), "joinCodes/482913")));
  });
  it("linking: Google + password on one account is one person; the same email on another uid gets nothing", async () => {
    const linked: Token = {
      email: "owner@example.com", email_verified: true,
      firebase: { sign_in_provider: "password", identities: { "google.com": ["g-1"], email: ["owner@example.com"] } },
    };
    await assertSucceeds(getDoc(doc(db(OWNER, linked), "businesses/b1")));
    await assertSucceeds(getDoc(doc(db(OWNER, { ...GOOGLE, email: "owner@example.com" }), "businesses/b1/customers/c1")));
    // A second account with the same (even verified) email is a different person: access is by uid only.
    const twin = db("twin", { ...linked, firebase: { sign_in_provider: "password", identities: { email: ["owner@example.com"] } } });
    await assertFails(getDoc(doc(twin, "businesses/b1")));
    await assertFails(getDoc(doc(twin, `users/${OWNER}`)));
    await assertFails(getDocs(query(collectionGroup(twin, "members"), where("uid", "==", OWNER))));
  });
});
