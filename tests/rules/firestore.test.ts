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

const db = (uid: string | null): Firestore =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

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
      await put(`businesses/${bid}/itemCosts/milk`, { businessId: bid, cost: 4800 });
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
        businessId: "b1", date: "2026-12-22", routeOrder: 1, lines: [{ itemId: "milk", planned: 1, delivered: 0 }],
        status: "pending", reason: null, note: null, markedBy: null, markedAt: null, ...extra,
      });
    await delivery("d1", { customerId: "c1", customerUid: CUST, areaId: "a1" });
    await delivery("d2", { customerId: "c2", customerUid: CUST2, areaId: "a2" });
    await delivery("d3", { customerId: "c3", areaId: "a1", status: "delivered", markedBy: OWNER, markedAt: now() });
    await put("businesses/b2/deliveries/x1", { businessId: "b2", customerId: "z1", areaId: "a1", date: "2026-12-22", status: "pending" });
    await put("businesses/b1/ledger/open_c1_1", { businessId: "b1", customerId: "c1", customerUid: CUST, type: "openingDue", amountPaise: 50000, createdBy: OWNER });
    await put("businesses/b1/ledger/open_c2_1", { businessId: "b1", customerId: "c2", customerUid: CUST2, type: "openingDue", amountPaise: 9000, createdBy: OWNER });
    await put("businesses/b1/bills/c1_2026-11", { businessId: "b1", customerId: "c1", customerUid: CUST, totalPaise: 180000 });
    await put("businesses/b1/paymentClaims/p1", { businessId: "b1", customerId: "c1", customerUid: CUST, amountPaise: 180000, status: "claimed" });
    await put("businesses/b1/dailySummaries/2026-12-22", { businessId: "b1", date: "2026-12-22", counts: {} });
    await put("joinCodes/482913", { businessId: "b1", kind: "customer", active: true });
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

describe("money is append-only", () => {
  const entry = { businessId: "b1", customerId: "c1", type: "payment", amountPaise: -50000, createdBy: OWNER };
  it("owner creates ledger entries but never edits or deletes them", async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_1"), entry));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/ledger/open_c1_1"), { amountPaise: 0 }));
    await assertFails(deleteDoc(doc(db(OWNER), "businesses/b1/ledger/open_c1_1")));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_2"), { ...entry, amountPaise: -500.5 }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_3"), { ...entry, type: "balance" }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/ledger/pay_4"), { ...entry, createdBy: STAFF }));
  });
  it("rates keep their history", async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), "businesses/b1/rates/r2"), { businessId: "b1", itemId: "milk", amount: 6200 }));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/rates/r1"), { amount: 1 }));
  });
  it("bills are function-written; owner records only sentAt", async () => {
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/bills/c1_2026-12"), { businessId: "b1", totalPaise: 1 }));
    await assertFails(updateDoc(doc(db(OWNER), "businesses/b1/bills/c1_2026-11"), { totalPaise: 1 }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "businesses/b1/bills/c1_2026-11"), { sentAt: now() }));
  });
  it("function-only collections are read-only for the owner", async () => {
    await assertSucceeds(getDoc(doc(db(OWNER), "businesses/b1/dailySummaries/2026-12-22")));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/dailySummaries/2026-12-22"), { businessId: "b1", counts: {} }));
    await assertFails(setDoc(doc(db(OWNER), "businesses/b1/changeLog/x"), { businessId: "b1" }));
  });
});

describe("staff see only their route", () => {
  it("reads deliveries in assigned areas only", async () => {
    const s = db(STAFF);
    await assertSucceeds(getDoc(doc(s, "businesses/b1/deliveries/d1")));
    await assertFails(getDoc(doc(s, "businesses/b1/deliveries/d2")));
    await assertSucceeds(getDocs(query(collection(s, "businesses/b1/deliveries"), where("areaId", "in", ["a1"]), where("date", "==", "2026-12-22"))));
    await assertFails(getDocs(query(collection(s, "businesses/b1/deliveries"), where("date", "==", "2026-12-22"))));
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
    await assertSucceeds(updateDoc(d1, { status: "notDelivered", reason: "locked", markedBy: STAFF, markedAt: Timestamp.fromMillis(Date.now() - 3 * 3_600_000) }));
  });

  it("undoes only their own marks", async () => {
    const s = db(STAFF);
    await assertSucceeds(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { status: "delivered", markedBy: STAFF, markedAt: now() }));
    await assertSucceeds(updateDoc(doc(s, "businesses/b1/deliveries/d1"), { status: "pending", markedBy: STAFF, markedAt: now() }));
    await assertFails(updateDoc(doc(s, "businesses/b1/deliveries/d3"), { status: "pending", markedBy: STAFF, markedAt: now() }));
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

  it("claims a payment only for their own customer record", async () => {
    const c = db(CUST);
    const claim = { businessId: "b1", customerId: "c1", customerUid: CUST, amountPaise: 180000, status: "claimed", paidOn: "2026-12-21" };
    await assertSucceeds(setDoc(doc(c, "businesses/b1/paymentClaims/p2"), claim));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/p3"), { ...claim, customerId: "c2" }));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/p4"), { ...claim, status: "confirmed" }));
    await assertFails(setDoc(doc(c, "businesses/b1/paymentClaims/p5"), { ...claim, amountPaise: 0 }));
    await assertFails(setDoc(doc(c, "businesses/b2/paymentClaims/p6"), { ...claim, businessId: "b2" }));
    await assertFails(updateDoc(doc(c, "businesses/b1/paymentClaims/p1"), { status: "confirmed", decidedBy: CUST }));
  });

  it("owner confirms a claim, once", async () => {
    const p1 = doc(db(OWNER), "businesses/b1/paymentClaims/p1");
    await assertFails(updateDoc(p1, { status: "confirmed", decidedBy: OWNER, amountPaise: 1 }));
    await assertSucceeds(updateDoc(p1, { status: "confirmed", decidedBy: OWNER, decidedAt: serverTimestamp() }));
    await assertFails(updateDoc(p1, { status: "rejected", decidedBy: OWNER }));
  });
});

describe("users, links and join codes", () => {
  it("users edit their own profile but cannot mark their phone verified", async () => {
    await assertSucceeds(setDoc(doc(db(CUST), `users/${CUST}`), { phoneVerified: false, lastRole: "customer" }));
    await assertFails(updateDoc(doc(db(CUST), `users/${CUST}`), { phoneVerified: true }));
    await assertFails(setDoc(doc(db("newbie"), "users/newbie"), { phoneVerified: true }));
    await assertFails(getDoc(doc(db(CUST2), `users/${CUST}`)));
  });
  it("links are function-written", async () => {
    await assertSucceeds(getDoc(doc(db(CUST), `users/${CUST}/links/b1`)));
    await assertFails(setDoc(doc(db(CUST), `users/${CUST}/links/b2`), { businessId: "b2", customerId: "z1" }));
  });
  it("join codes cannot be read or listed", async () => {
    await assertFails(getDoc(doc(db(CUST), "joinCodes/482913")));
    await assertFails(getDocs(collection(db(CUST), "joinCodes")));
  });
  it("a user finds their own memberships, nobody else's", async () => {
    await assertSucceeds(getDocs(query(collectionGroup(db(STAFF), "members"), where("uid", "==", STAFF))));
    await assertFails(getDocs(query(collectionGroup(db(STAFF), "members"), where("uid", "==", OWNER))));
  });
});
