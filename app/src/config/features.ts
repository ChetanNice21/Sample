/** Feature flags, read from .env at build time. */
export const features = {
  /** Phone OTP sign-in. Off until SMS costs and the Blaze plan are sorted (see docs/PROGRESS.md). */
  phoneAuth: import.meta.env.VITE_ENABLE_PHONE_AUTH === "true",
} as const;
