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

/** Six random digits from a CSPRNG (works in browsers and Node). */
export function randomJoinCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  return String(n).padStart(JOIN_CODE_LENGTH, "0");
}

export interface JoinArea {
  id: string;
  name: string;
  kind: "society" | "houses";
  wings: { id: string; name: string }[];
}

/** joinCodes/{code}. Anyone signed in can get it by exact code; only the owner writes it. */
export interface JoinCodeDoc {
  businessId: string;
  businessName: string;
  kind: JoinKind;
  /** Set for a personal invite to one existing customer record. */
  customerId: string | null;
  active: boolean;
  /** Staff codes expire; customer codes do not. Firestore Timestamp or null. */
  expiresAt: unknown;
  createdBy: string;
  /** Snapshot of the business's areas for the join form. The owner refreshes it when areas change. */
  areas: JoinArea[];
  /** A personal staff invite (Phase 3 Step 2): single use, matched to this helper's StaffInvite by `inviteId`. */
  inviteId?: string | null;
  helperName?: string | null;
}

export type JoinRequestStatus = "pending" | "approved" | "rejected";

/** businesses/{bid}/joinRequests/{uid}: written by the requester, decided by the owner. */
export interface JoinRequest {
  businessId: string;
  uid: string;
  code: string;
  kind: JoinKind;
  customerId: string | null;
  name: string;
  areaId: string | null;
  wingId: string | null;
  flat: string | null;
  houseNo: string | null;
  status: JoinRequestStatus;
  createdAt: unknown;
}
