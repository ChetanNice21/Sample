/** Firestore shapes shared by the app, functions and rules tests. See docs/PLAN.md §4. */
import type { DuesCache } from "./ledger";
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
  /** The user's own screen language ("en", "hi", "mr"); saved from Welcome or Settings. */
  lang?: "en" | "hi" | "mr";
  /** The user's own colour theme and light/dark choice (Appearance); each user chooses for themselves. */
  theme?: string;
  themeMode?: "light" | "dark" | "system";
}

export interface Member {
  businessId: string;
  uid: string;
  role: MemberRole;
  areaIds: string[];
  status: "active" | "invited" | "removed";
  name?: string;
  businessName?: string;
  /** IST day (YYYY-MM-DD) the owner took this helper's route over; that day's marks by the helper are refused. */
  takeoverDate?: string | null;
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
  total?: number;
  /** Quantity actually delivered per item (partial deliveries counted as delivered). */
  delivered?: { name: string; unit: string; qty: number }[];
  /** What the day earned in paise, priced with the rate valid on that day. Rewritten from the rows, never incremented. */
  earnedPaise?: number;
  /** Delivered lines with no rate (not counted in earnedPaise). */
  unpriced?: number;
  /** Profit estimate inputs, only when the owner entered purchase costs (owner-only document). Rewritten from the rows. */
  profit?: {
    /** Revenue and cost of delivered lines that have a purchase cost. Profit = earnedPaise - costPaise. */
    earnedPaise: number;
    costPaise: number;
    /** Revenue of delivered lines with no purchase cost (left out of the profit). */
    uncostedPaise: number;
    byItem: { itemId: string; name: string; earnedPaise: number; costPaise: number }[];
  };
}

// ---------- Business setup (wizard) ----------
export interface PackSize {
  id: string;
  /** What the vendor typed, for example "500 ml" or "1 packet". */
  label: string;
  /** Quantity in the item's unit (500 ml of a litre item is 0.5). */
  qty: number;
}

/** businesses/{bid}/items/{id} */
export interface Item {
  businessId: string;
  name: string;
  /** Template key (milkCow, curd ...) or null for the vendor's own item. */
  templateKey: string | null;
  unit: string;
  kind: "recurring" | "onDemand";
  packSizes: PackSize[];
  active: boolean;
}

/** businesses/{bid}/rates/{id}. Create-only, so the rate history is kept. `amount` is paise. */
export interface Rate {
  businessId: string;
  itemId: string;
  packSizeId: string;
  effectiveFrom: string;
  amount: number;
  /** Day-specific rate: ISO weekdays it applies to (7 = Sunday). Absent = the normal rate. */
  weekdays?: number[] | null;
  /** Ends an earlier day-specific rate for these weekdays from effectiveFrom (amount is then 0). */
  cleared?: boolean;
  createdAt: unknown;
}

/** businesses/{bid}/areas/{id} */
export interface Area {
  businessId: string;
  kind: "society" | "houses";
  name: string;
  routeOrder: number;
  wings: { id: string; name: string }[];
}

export interface CustomUnit {
  name: string;
  /** Short text printed on bills, for example "pkt". */
  billLabel: string;
}

export interface ShiftWindow {
  on: boolean;
  fromMin: number;
  toMin: number;
}

/** Delivery settings on the business doc. Days are ISO weekdays: 1 = Monday ... 7 = Sunday. */
export interface DeliverySettings {
  days: number[];
  shifts: { morning: ShiftWindow; evening: ShiftWindow };
  /** Minutes after midnight. */
  cutoffMin: number;
  cutoffApplies: "nightBefore" | "sameDay";
}

/** A helper the owner invited in the wizard; they join with the staff code and the owner approves. */
export interface StaffInvite {
  id: string;
  name: string;
  phone: string;
  areaIds: string[];
  invitedAt: number;
  /** This helper's own single-use join code (Phase 3 Step 2). Null or missing on old invites that used the shared code. */
  code?: string | null;
}

/** One small record per change to a delivery (who marked what and when). Owner-read only. */
export interface DeliveryLogEntry {
  businessId: string;
  date: string;
  kind: "mark" | "bulk" | "edit" | "takeover" | "giveback";
  by: string;
  byName: string;
  role: "owner" | "staff";
  /** Client time of the change, so an offline mark keeps its real time. */
  at: unknown;
  deliveryId?: string;
  customerName?: string;
  spot?: string;
  areaId?: string;
  status?: "pending" | "delivered" | "notDelivered";
  reason?: string | null;
  note?: string | null;
  /** Bulk marks: how many deliveries. */
  count?: number;
  /** Takeover and give back: the helper. */
  helperName?: string;
}

// ---------- Customers and plans ----------
export type ScheduleKind = "daily" | "alternate" | "weekdays" | "sundays";

/** `anchor` (YYYY-MM-DD) is the first delivery day of an alternate-day schedule. */
export interface Schedule {
  kind: ScheduleKind;
  anchor?: string;
}

export interface PlanLine {
  itemId: string;
  packSizeId: string;
  /** Number of packs per delivery. */
  qty: number;
}

/** businesses/{bid}/customers/{id}. Staff never read this; names and flats are copied onto delivery docs. */
export interface Customer {
  businessId: string;
  name: string;
  phone: string | null;
  areaId: string | null;
  wingId: string | null;
  flat: string | null;
  houseNo: string | null;
  address: string | null;
  status: "active" | "new" | "removed";
  linkedUid?: string | null;
  source?: string;
  /**
   * Derived cache of this customer's ledger (see ledger.ts), updated in the same batch as every ledger entry with
   * increments. Never the source of truth: the ledger is, and the customer screen repairs a cache that drifted.
   */
  dues?: DuesCache;
  /** Σ of all ledger amounts (what they owe; negative = advance). Queried for "Dues pending" and the dashboard. */
  duePaise?: number;
  /** Oldest unpaid period after oldest-first allocation ("0000-00" = before the app), null when nothing is due. */
  dueSince?: string | null;
}

/** businesses/{bid}/plans/{id}: the default order. A new doc starts on `effectiveFrom`. */
export interface Plan {
  businessId: string;
  customerId: string;
  customerUid?: string | null;
  effectiveFrom: string;
  schedule: Schedule;
  items: PlanLine[];
}

export const SCHEDULE_LABEL: Record<ScheduleKind, string> = {
  daily: "Daily",
  alternate: "Alternate days",
  weekdays: "Weekdays",
  sundays: "Sundays only",
};

// ---------- Deliveries (Today) ----------
export interface DeliveryLine {
  itemId: string;
  itemName: string;
  unit: string;
  packSizeId: string;
  packLabel: string;
  /** Packs per delivery. */
  packs: number;
  /** Planned quantity in the item's unit (packs × pack size). */
  qty: number;
  /** Quantity actually delivered when the owner changed it (partial); null = as planned. */
  delivered: number | null;
}

export interface DeliveryExtra {
  itemId: string;
  itemName: string;
  unit: string;
  packSizeId: string;
  packLabel: string;
  packs: number;
  qty: number;
  /** Set when the extra comes from a customer's one-time order (oneTimeOrders doc id). */
  orderId?: string;
}

export const NOT_DELIVERED_REASONS = ["Door locked", "Customer said no", "Out of stock", "Other"] as const;
export type NotDeliveredReason = (typeof NOT_DELIVERED_REASONS)[number];

/** businesses/{bid}/deliveries/{date_customerId}: one record per customer per day. */
export interface Delivery {
  businessId: string;
  date: string;
  customerId: string;
  customerUid?: string | null;
  areaId: string;
  wingId: string | null;
  routeOrder: number;
  customerName: string;
  /** "A-302" or "House 14": copied here because staff cannot read customers. */
  spot: string;
  lines: DeliveryLine[];
  extras: DeliveryExtra[];
  status: DeliveryStatus;
  reason: string | null;
  note: string | null;
  markedBy: string | null;
  markedAt: unknown;
  /** Set once when the day sheet creates the doc; rules forbid changing it, so a second build cannot overwrite marks. */
  builtAt?: unknown;
  /** Complaint id when the owner credited this day ("Credit the day"); status, lines and extras are then frozen. */
  creditId?: string | null;
  editedAt?: unknown;
}
