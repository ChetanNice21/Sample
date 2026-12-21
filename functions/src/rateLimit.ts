import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/https";
import { db } from "./admin.js";

/** Fixed-window limit per uid and action, stored in rateLimits/{uid_action} (no client access). */
export async function rateLimit(uid: string, action: string, max: number, windowMin: number) {
  const ref = db.doc(`rateLimits/${uid}_${action}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Timestamp.now();
    const start = snap.get("windowStart") as Timestamp | undefined;
    const fresh = !start || now.toMillis() - start.toMillis() > windowMin * 60_000;
    const count = fresh ? 0 : (snap.get("count") as number);
    if (count >= max) {
      throw new HttpsError("resource-exhausted", "Too many attempts. Please wait a few minutes and try again.");
    }
    tx.set(ref, fresh ? { windowStart: now, count: 1 } : { count: FieldValue.increment(1) }, { merge: true });
  });
}
