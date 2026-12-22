import type { Role } from "@doordelee/shared";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  type AuthError,
  type ConfirmationResult,
  type OAuthCredential,
  type User,
} from "firebase/auth";
import { errorCode, LINK_NEEDED, logAuthError, sameEmail } from "./email-auth";
import { auth } from "./firebase-app";

// Auth only: Welcome imports this, and must not pull in Firestore (rememberRole loads it when it runs).
export { homePath } from "./home-path";

/**
 * A Google sign-in refused because the same email already has an email + password account. Kept in memory only (never
 * stored or logged), until that person signs in with their password: then Google is linked to that same account.
 */
let pendingGoogle: { email: string; credential: OAuthCredential } | null = null;

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  pendingGoogle = null;
  try {
    return await signInWithPopup(auth, provider);
  } catch (e) {
    if (errorCode(e) === LINK_NEEDED) {
      const credential = GoogleAuthProvider.credentialFromError(e as AuthError);
      const email = (e as AuthError).customData?.email;
      if (credential && email) pendingGoogle = { email, credential };
    }
    throw e;
  }
}

/**
 * Links the pending Google sign-in to the account that just signed in with its password, only when it is provably the
 * same person: the same email, already verified on the password account. Otherwise the pending sign-in is dropped, so
 * two different people are never merged. Returns whether Google was linked.
 */
async function linkPendingGoogle(user: User): Promise<boolean> {
  const p = pendingGoogle;
  pendingGoogle = null;
  if (!p || !user.emailVerified || !sameEmail(user.email, p.email)) return false;
  try {
    await linkWithCredential(user, p.credential);
    return true;
  } catch (e) {
    logAuthError(errorCode(e)); // e.g. credential-already-in-use: that Google account belongs to someone else
    return false;
  }
}

let verifier: RecaptchaVerifier | null = null;
/** Sends an OTP to an Indian mobile number. `containerId` hosts the invisible reCAPTCHA. */
export async function sendOtp(tenDigits: string, containerId: string): Promise<ConfirmationResult> {
  verifier ??= new RecaptchaVerifier(auth, containerId, { size: "invisible" });
  return signInWithPhoneNumber(auth, `+91${tenDigits}`, verifier);
}

export async function rememberRole(uid: string, role: Role, businessId: string | null = null) {
  const [{ doc, setDoc }, { db }] = await Promise.all([import("firebase/firestore"), import("./firebase")]);
  await setDoc(doc(db, "users", uid), { lastRole: role, lastBusinessId: businessId }, { merge: true });
}

export const signOut = () => {
  pendingGoogle = null;
  return fbSignOut(auth);
};

/** Signs in; if a Google sign-in for the same email was waiting to be linked, links it. Returns whether it did. */
export async function signInWithEmail(email: string, password: string): Promise<{ linkedGoogle: boolean }> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return { linkedGoogle: await linkPendingGoogle(cred.user) };
}

/** Creates the account and sends the verification email. A failed send is not fatal: "Check your email" has Resend. */
export async function signUpWithEmail(email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await sendEmailVerification(cred.user).catch((e) => logAuthError(errorCode(e)));
  return cred;
}

export async function resendVerification() {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
}

/** Reloads the user and its token (so the rules next step see email_verified). Returns whether the email is verified. */
export async function refreshVerified(): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) return false;
  await u.reload();
  if (u.emailVerified) await u.getIdToken(true);
  return u.emailVerified;
}

/** The caller shows the same neutral message whether or not the account exists (enumeration protection is on server side). */
export const sendReset = (email: string) => sendPasswordResetEmail(auth, email.trim());
