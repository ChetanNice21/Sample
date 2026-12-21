/** Firestore shapes shared by the app, functions and rules tests. See docs/PLAN.md §4. */
export type Role = "owner" | "staff" | "customer";
export type MemberRole = "owner" | "staff";
export type DeliveryStatus = "pending" | "delivered" | "notDelivered" | "skipped";

export const STAFF_DELIVERY_FIELDS = ["status", "reason", "note", "markedBy", "markedAt"] as const;

export interface UserProfile {
  displayName: string | null;
  phone: string | null;
  phoneVerified: boolean;
  lastRole: Role | null;
  lastBusinessId: string | null;
}

export interface Member {
  businessId: string;
  uid: string;
  role: MemberRole;
  areaIds: string[];
  status: "active" | "invited" | "removed";
  name?: string;
  businessName?: string;
}

/** A customer's link to one vendor, at users/{uid}/links/{businessId}. Written by the owner when approving a join request. */
export interface CustomerLink {
  businessId: string;
  customerId: string;
  businessName: string;
  linkedAt: unknown;
}

/** One record per vendor per day, maintained by a function trigger. Screens read this, never scan deliveries. */
export interface DailySummary {
  businessId: string;
  date: string;
  counts: Record<DeliveryStatus, number>;
  /** Planned quantity per item and pack size, for the "Load the van" hero. */
  load: Record<string, number>;
}
