/** Join codes are 6 digits; invite links are /join/{code}. */
export const JOIN_CODE_LENGTH = 6;
export const JOIN_CODE_RE = /^\d{6}$/;

export type JoinKind = "customer" | "staff";

export function normaliseJoinCode(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  return JOIN_CODE_RE.test(digits) ? digits : null;
}

/** Accepts a bare code or any URL ending in /join/{code}. */
export function parseJoinInput(input: string): string | null {
  const m = input.trim().match(/\/join\/(\d{6})\b/);
  return m?.[1] ?? normaliseJoinCode(input);
}
