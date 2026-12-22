import { HttpsError, type CallableRequest } from "firebase-functions/https";

/**
 * Same test as signedIn() in firestore.rules: a verified email (Google always is; email + password only once the
 * link in the email is opened) or a phone proved by OTP. An unverified email + password account gets nothing.
 */
export function isTrustedIdentity(token: { email_verified?: unknown; firebase?: { sign_in_provider?: unknown } }): boolean {
  return token.email_verified === true || token.firebase?.sign_in_provider === "phone";
}

/** The caller's uid, only for a trusted identity. Never matches or merges people by email. */
export function requireTrustedUid(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError("unauthenticated", "Please sign in first.");
  if (!isTrustedIdentity(req.auth.token)) throw new HttpsError("permission-denied", "Please verify your email first.");
  return req.auth.uid;
}
