import type { Area, DeliverySettings, Item, StaffInvite } from "@doordelee/shared";
import { createContext, use } from "react";

export type OwnerBase = {
  bid: string;
  name: string;
  demo: boolean;
  setupDone: boolean;
  setupStep: number;
  staffInvites: StaffInvite[];
  tz: string;
  upiId: string;
  delivery: DeliverySettings | null;
  areas: (Area & { id: string })[];
  items: (Item & { id: string })[];
};

export const OwnerContext = createContext<{ base: OwnerBase; refresh: () => void } | null>(null);
export function useOwner() {
  const c = use(OwnerContext);
  if (!c) throw new Error("useOwner outside OwnerLayout");
  return c;
}
