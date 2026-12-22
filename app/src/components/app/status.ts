import i18n from "i18next";
import type { NotDeliveredReason } from "@doordelee/shared";

export type StatusTone = "success" | "warn" | "danger" | "pending";

/** Named statuses map to a fixed tone; the label comes from shared:status.<name>. Colour is always paired with an icon. */
export const STATUS = {
  delivered: { tone: "success" },
  paid: { tone: "success" },
  pending: { tone: "pending" },
  changed: { tone: "warn" },
  skipped: { tone: "warn" },
  partial: { tone: "warn" },
  notDelivered: { tone: "danger" },
  dues: { tone: "danger" },
  sent: { tone: "success" },
  waiting: { tone: "pending" },
  unpaid: { tone: "danger" },
  claimed: { tone: "warn" },
  confirmed: { tone: "success" },
  rejected: { tone: "danger" },
} as const satisfies Record<string, { tone: StatusTone }>;

export type StatusName = keyof typeof STATUS;



const REASON_KEY = {
  "Door locked": "doorLocked",
  "Customer said no": "customerSaidNo",
  "Out of stock": "outOfStock",
  Other: "other",
} as const satisfies Record<NotDeliveredReason, string>;

/** The stored reason (always English) shown in the screen language. Free text from older records is returned as is. */
export function reasonLabel(r: string): string {
  const k = (REASON_KEY as Record<string, "doorLocked" | "customerSaidNo" | "outOfStock" | "other">)[r];
  return k ? i18n.t(`shared:reason.${k}`) : r;
}
