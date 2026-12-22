import type { Role } from "@doordelee/shared";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  type ConfirmationResult,
} from "firebase/auth";
import { errorCode, logAuthError } from "./email-auth";
import { auth } from "./firebase-app";

// Auth only: Welcome imports this, and must not pull in Firestore (rememberRole loads it when it runs).
export { homePath } from "./home-path";

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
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

export const signOut = () => fbSignOut(auth);

export const signInWithEmail = (email: string, password: string) => signInWithEmailAndPassword(auth, email.trim(), password);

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
