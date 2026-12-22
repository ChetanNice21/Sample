import { FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/https";
import { logger } from "firebase-functions";
import { db } from "./admin.js";
import { requireTrustedUid } from "./identity.js";
import { linkCustomer } from "./link.js";

/**
 * Called after every sign-in. Records phoneVerified from the auth token (only phone OTP sign-in
 * sets token.phone_number), then auto-links customer records with that exact verified phone.
 * An unverified phone (e.g. typed in after Google sign-in) never links anything, and nothing ever links by email.
 * An unverified email + password account is refused outright (same test as the rules).
 */
export const syncProfile = onCall(async (req) => {
  const uid = requireTrustedUid(req);
  if (!req.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  const phone = (req.auth.token.phone_number as string | undefined) ?? null;
  const userRef = db.doc(`users/${uid}`);
  const user = await userRef.get();
  await userRef.set(
    {
      displayName: user.get("displayName") ?? (req.auth.token.name as string | undefined) ?? null,
      ...(phone ? { phone, phoneVerified: true } : { phoneVerified: user.get("phoneVerified") ?? false }),
      lastRole: user.get("lastRole") ?? null,
      lastBusinessId: user.get("lastBusinessId") ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  let linked = 0;
  if (phone) {
    const matches = await db.collectionGroup("customers").where("phone", "==", phone).limit(50).get();
    for (const d of matches.docs) {
      const bid = d.get("businessId") as string;
      if (d.get("linkedUid")) continue;
      if ((await db.doc(`users/${uid}/links/${bid}`).get()).exists) continue; // one record per vendor
      try {
        await linkCustomer(bid, d.id, uid);
        linked++;
      } catch (e) {
        logger.warn("auto-link skipped", { bid, customerId: d.id, error: String(e) });
      }
    }
  }
  return { phoneVerified: !!phone || user.get("phoneVerified") === true, linked };
});
