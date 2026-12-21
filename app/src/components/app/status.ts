export type StatusTone = "success" | "warn" | "danger" | "pending";

/** Named statuses map to a fixed tone and label; colour is always paired with an icon. */
export const STATUS = {
  delivered: { tone: "success", label: "Delivered" },
  paid: { tone: "success", label: "Paid" },
  pending: { tone: "pending", label: "Pending" },
  changed: { tone: "warn", label: "Changed" },
  skipped: { tone: "warn", label: "Skipped" },
  partial: { tone: "warn", label: "Partial" },
  notDelivered: { tone: "danger", label: "Not delivered" },
  dues: { tone: "danger", label: "Dues" },
  claimed: { tone: "warn", label: "Payment claimed" },
  confirmed: { tone: "success", label: "Confirmed" },
  rejected: { tone: "danger", label: "Not received" },
} as const satisfies Record<string, { tone: StatusTone; label: string }>;

export type StatusName = keyof typeof STATUS;


