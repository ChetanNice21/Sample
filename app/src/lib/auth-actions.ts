import type { Role } from "@doordelee/shared";
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  type ConfirmationResult,
} from "firebase/auth";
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
