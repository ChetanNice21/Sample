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
  /** The vendor's language: the bill text sent to customers uses it (not the screen language). */
  lang: "en" | "hi" | "mr";
  delivery: DeliverySettings | null;
  /** Last month whose bills are closed into the ledger (YYYY-MM), or null. */
  closedThrough: string | null;
  /** The business's first month (from createdAt, business timezone): month close starts there. */
  firstMonth: string;
  /** Backups (Phase 2 Step 7): last Google Drive backup, and whether to back up when the app opens. */
  backup: { lastAt: Date | null; lastId: string | null; lastFileId: string | null; lastReads: number | null; onOpen: boolean };
  areas: (Area & { id: string })[];
  items: (Item & { id: string })[];
};

export const OwnerContext = createContext<{ base: OwnerBase; refresh: () => void } | null>(null);
export function useOwner() {
  const c = use(OwnerContext);
  if (!c) throw new Error("useOwner outside OwnerLayout");
  return c;
}
