import { z } from "zod";

// Pure helpers for email + password sign-in (no Firebase import, so they are cheap to load and easy to test).

export const MIN_PASSWORD = 8;
/** Seconds the UI makes people wait between two verification or reset emails. */
export const RESEND_COOLDOWN_S = 60;

const email = z.string().trim().min(1, "emailRequired").pipe(z.email("emailInvalid"));

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "passwordRequired"),
});

export const signUpSchema = z
  .object({
    email,
    password: z.string().min(MIN_PASSWORD, "passwordShort"),
    confirm: z.string().min(1, "confirmRequired"),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "confirmMismatch" });

export const forgotSchema = z.object({ email });

export type SignInValues = z.infer<typeof signInSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;

/** What the person sees. Each kind has a text in the auth locale files under `err.<kind>`. */
export type AuthErrorKind =
  | "wrongCredentials"
  | "emailInUse"
  | "tooMany"
  | "offline"
  | "weakPassword"
  | "invalidEmail"
  | "disabled"
  | "generic";

/** Maps a Firebase Auth error code to a kind. Unknown codes (and non-errors) become "generic". */
export function authErrorKind(code: unknown): AuthErrorKind {
  switch (code) {
    // With email enumeration protection on, a wrong password and an unknown email both arrive as invalid-credential.
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-login-credentials":
      return "wrongCredentials";
    case "auth/email-already-in-use":
      return "emailInUse";
    case "auth/too-many-requests":
      return "tooMany";
    case "auth/network-request-failed":
      return "offline";
    case "auth/weak-password":
      return "weakPassword";
    case "auth/invalid-email":
      return "invalidEmail";
    case "auth/user-disabled":
      return "disabled";
    default:
      return "generic";
  }
}

/**
 * Google sign-in for an email that already has an email + password account (Firebase "one account per email"). The
 * person proves the password account is theirs by signing in with it; then Google is linked (lib/auth-actions.ts).
 */
export const LINK_NEEDED = "auth/account-exists-with-different-credential";

/** Same mailbox: emails compare without case or surrounding spaces. Empty or missing never matches. */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = a?.trim().toLowerCase();
  return !!x && x === b?.trim().toLowerCase();
}

/** Kinds where the account may really be a Google one, so "Continue with Google" is offered next to the message. */
export const offersGoogle = (k: AuthErrorKind) => k === "wrongCredentials" || k === "emailInUse";

/** Reads `.code` off anything thrown, and also reports an offline browser as a network error. */
export function errorCode(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code;
  return typeof navigator !== "undefined" && navigator.onLine === false ? "auth/network-request-failed" : "unknown";
}

/** Logs the error code only: never the password, the email or a token. */
export function logAuthError(code: string) {
  console.warn("[auth]", code);
}

type MinimalUser = { emailVerified: boolean; providerData: ReadonlyArray<{ providerId: string }> };

/** True for an email + password account whose email is not verified yet (Google accounts arrive verified). */
export const needsEmailVerification = (u: MinimalUser | null | undefined): boolean =>
  !!u && !u.emailVerified && u.providerData.some((p) => p.providerId === "password");
