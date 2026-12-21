/** Feature flags, read from .env at build time. */
export const features = {
  /** Phone OTP sign-in. Off until SMS costs and the Blaze plan are sorted (see docs/PROGRESS.md). */
  phoneAuth: import.meta.env.VITE_ENABLE_PHONE_AUTH === "true",
  /**
   * Cloud Functions (functions/: syncProfile, join-code callables). Off in Phase 1: joining runs on
   * Firestore only (lookup by code + owner-approved join request). Planned to return in Phase 2.
   */
  functions: import.meta.env.VITE_ENABLE_FUNCTIONS === "true",
} as const;
