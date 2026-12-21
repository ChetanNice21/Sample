import type { CustomerLink, Member, Role } from "@doordelee/shared";
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  type ConfirmationResult,
} from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "./firebase";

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
  await setDoc(doc(db, "users", uid), { lastRole: role, lastBusinessId: businessId }, { merge: true });
}

export const signOut = () => fbSignOut(auth);

/** Where a signed-in user should land, from their chosen role and what they belong to. */
export function homePath(role: Role | null, memberships: Member[], links: CustomerLink[], lastBusinessId?: string | null): string {
  const owned = memberships.filter((m) => m.role === "owner");
  const staff = memberships.filter((m) => m.role === "staff");
  if (role === "owner") {
    const b = owned.find((m) => m.businessId === lastBusinessId) ?? owned[0];
    return b ? `/o/${b.businessId}/today` : "/o/setup";
  }
  if (role === "staff") {
    const b = staff.find((m) => m.businessId === lastBusinessId) ?? staff[0];
    return b ? `/s/${b.businessId}/today` : "/join";
  }
  if (role === "customer") return links.length ? "/c/home" : "/join";
  return "/welcome";
}
