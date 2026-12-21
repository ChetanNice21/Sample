import type { CustomerLink, CutoffSettings, Holiday, Item, OrderChange, Pause, Plan, Rate } from "@doordelee/shared";
import { createContext, use } from "react";
import type { CustomerOffer } from "./offers";

export type VendorProfile = { name: string; phone: string | null; upiId: string | null; cutoff: CutoffSettings; days: number[] };

/** Everything one customer can see about one vendor. Vendors are never merged. */
export type VendorData = {
  bid: string;
  index: number;
  name: string;
  customerId: string;
  link: CustomerLink;
  loaded: boolean;
  profile: VendorProfile | null;
  items: (Item & { id: string })[];
  rates: Rate[];
  plans: Plan[];
  changes: (OrderChange & { id: string })[];
  pauses: (Pause & { id: string })[];
  /** Upcoming holidays and out-of-stock days (linked customers can read them). */
  holidays: Holiday[];
};

export type CustomerState = {
  uid: string;
  name: string;
  vendors: VendorData[];
  /** The vendor picked in the switcher (?v=bid), the first one by default. */
  vendor: VendorData;
  setVendor: (bid: string) => void;
  /** Ticks every 30 s so cutoffs lock on screen without a reload. */
  now: Date;
  /** Offers this customer can see now (started, valid, in their audience, not muted), all vendors. */
  offers: CustomerOffer[];
  /** Vendors whose offers are muted on this device. */
  muted: Set<string>;
  setMuted: (bid: string, on: boolean) => void;
  /** When the notifications list was last opened, per vendor (ms). */
  seenAt: Record<string, number>;
  markSeen: (bid: string) => void;
};

export const CustomerContext = createContext<CustomerState | null>(null);
export function useCustomer() {
  const c = use(CustomerContext);
  if (!c) throw new Error("useCustomer outside CustomerLayout");
  return c;
}
