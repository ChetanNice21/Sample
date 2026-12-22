import { describe, expect, it } from "vitest";
import { authErrorKind, forgotSchema, LINK_NEEDED, needsEmailVerification, offersGoogle, sameEmail, signInSchema, signUpSchema } from "./email-auth";

const msgs = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues.map((i) => i.message) ?? [];

describe("signInSchema", () => {
  it("accepts an email and any non-empty password", () => {
    expect(signInSchema.safeParse({ email: " a@b.co ", password: "x" }).success).toBe(true);
  });
  it("rejects a bad email and an empty password", () => {
    expect(msgs(signInSchema.safeParse({ email: "nope", password: "" }))).toEqual(["emailInvalid", "passwordRequired"]);
    expect(msgs(signInSchema.safeParse({ email: "", password: "x" }))).toEqual(["emailRequired"]);
  });
});

describe("signUpSchema", () => {
  const ok = { email: "a@b.co", password: "12345678", confirm: "12345678" };
  it("accepts 8 characters that match", () => expect(signUpSchema.safeParse(ok).success).toBe(true));
  it("rejects fewer than 8 characters", () => {
    expect(msgs(signUpSchema.safeParse({ ...ok, password: "1234567", confirm: "1234567" }))).toEqual(["passwordShort"]);
  });
  it("rejects a confirmation that differs", () => {
    const r = signUpSchema.safeParse({ ...ok, confirm: "87654321" });
    expect(msgs(r)).toEqual(["confirmMismatch"]);
    expect(r.error?.issues[0]?.path).toEqual(["confirm"]);
  });
  it("rejects an empty confirmation", () => {
    expect(msgs(signUpSchema.safeParse({ ...ok, confirm: "" }))).toContain("confirmRequired");
  });
});

describe("forgotSchema", () => {
  it("needs a valid email", () => {
    expect(forgotSchema.safeParse({ email: "a@b.co" }).success).toBe(true);
    expect(msgs(forgotSchema.safeParse({ email: "a@" }))).toEqual(["emailInvalid"]);
  });
});

describe("authErrorKind", () => {
  it.each([
    ["auth/invalid-credential", "wrongCredentials"],
    ["auth/wrong-password", "wrongCredentials"],
    ["auth/user-not-found", "wrongCredentials"],
    ["auth/email-already-in-use", "emailInUse"],
    ["auth/too-many-requests", "tooMany"],
    ["auth/network-request-failed", "offline"],
    ["auth/weak-password", "weakPassword"],
    ["auth/invalid-email", "invalidEmail"],
    ["auth/user-disabled", "disabled"],
    ["auth/something-new", "generic"],
    [undefined, "generic"],
  ])("%s -> %s", (code, kind) => expect(authErrorKind(code)).toBe(kind));

  it("offers Google only where the account may be a Google one", () => {
    expect(offersGoogle("wrongCredentials")).toBe(true);
    expect(offersGoogle("emailInUse")).toBe(true);
    expect(offersGoogle("tooMany")).toBe(false);
  });
});

describe("needsEmailVerification", () => {
  const pw = [{ providerId: "password" }];
  it("gates an unverified password account", () => expect(needsEmailVerification({ emailVerified: false, providerData: pw })).toBe(true));
  it("lets a verified password account in", () => expect(needsEmailVerification({ emailVerified: true, providerData: pw })).toBe(false));
  it("never gates Google accounts", () => {
    expect(needsEmailVerification({ emailVerified: false, providerData: [{ providerId: "google.com" }] })).toBe(false);
  });
  it("ignores signed-out", () => {
    expect(needsEmailVerification(null)).toBe(false);
    expect(needsEmailVerification(undefined)).toBe(false);
  });
});

describe("account linking guard", () => {
  it("links only the same mailbox", () => {
    expect(sameEmail("Asha@Example.com ", "asha@example.com")).toBe(true);
    expect(sameEmail("asha@example.com", "asha2@example.com")).toBe(false);
  });
  it("never matches a missing or empty email", () => {
    expect(sameEmail(null, "asha@example.com")).toBe(false);
    expect(sameEmail("", "")).toBe(false);
    expect(sameEmail(undefined, undefined)).toBe(false);
  });
  it("the link error is the account-exists code", () => expect(LINK_NEEDED).toBe("auth/account-exists-with-different-credential"));
});
