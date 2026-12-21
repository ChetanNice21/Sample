import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import { db } from "./admin.js";

/** Collections whose docs carry customerUid so the customer can read them. */
const CUSTOMER_COLLECTIONS = ["plans", "orderChanges", "pauses", "deliveries", "ledger", "bills", "paymentClaims"];

/**
 * Links a signed-in user to one customer record of one business: sets linkedUid, writes
 * users/{uid}/links/{bid}, and stamps customerUid on that customer's existing records.
 */
export async function linkCustomer(bid: string, customerId: string, uid: string): Promise<void> {
  const customerRef = db.doc(`businesses/${bid}/customers/${customerId}`);
  const profile = await db.doc(`businesses/${bid}/public/profile`).get();
  await db.runTransaction(async (tx) => {
    const c = await tx.get(customerRef);
    if (!c.exists) throw new Error("customer missing");
    const linked = c.get("linkedUid") as string | null | undefined;
    if (linked && linked !== uid) throw new Error("customer already linked to another account");
    tx.update(customerRef, { linkedUid: uid });
    tx.set(db.doc(`users/${uid}/links/${bid}`), {
      businessId: bid,
      customerId,
      businessName: (profile.get("name") as string | undefined) ?? "",
      linkedAt: FieldValue.serverTimestamp(),
    });
  });
  await stampCustomerUid(bid, customerId, uid);
}

async function stampCustomerUid(bid: string, customerId: string, uid: string) {
  const writer = db.bulkWriter();
  for (const coll of CUSTOMER_COLLECTIONS) {
    let last: DocumentReference | undefined;
    // Paginate so a long history never loads at once.
    for (;;) {
      let q = db.collection(`businesses/${bid}/${coll}`).where("customerId", "==", customerId).orderBy("__name__").limit(400);
      if (last) q = q.startAfter(last);
      const page = await q.get();
      for (const d of page.docs) if (d.get("customerUid") !== uid) writer.update(d.ref, { customerUid: uid });
      if (page.size < 400) break;
      last = page.docs[page.docs.length - 1]!.ref;
    }
  }
  await writer.close();
}
