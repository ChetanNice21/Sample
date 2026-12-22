import { formatQty, type DeliveryLine, type DeliveryLogEntry } from "@doordelee/shared";
import type { DeliveryCardStatus } from "@/components/app/DeliveryCard";
import type { DeliveryRow } from "./data";

/** A line's quantity that counts: the partial amount when the owner changed it, else the plan. */
export const lineQty = (l: DeliveryLine) => l.delivered ?? l.qty;

export const isChanged = (r: DeliveryRow) => r.extras.length > 0 || r.lines.some((l) => l.delivered != null && l.delivered !== l.qty);

export function cardStatus(r: DeliveryRow): DeliveryCardStatus {
  if (r.status === "delivered") return "delivered";
  if (r.status === "notDelivered") return "notDelivered";
  if (r.status === "skipped") return "skipped";
  return isChanged(r) ? "changed" : "pending";
}

/** "Milk – Cow 1 L + Curd 500 g" using the pack labels. */
export const itemsText = (r: DeliveryRow) =>
  [...r.lines.map((l) => `${l.itemName} ${l.packs > 1 ? `${l.packs} × ` : ""}${l.packLabel}`), ...r.extras.map((e) => `+ ${e.itemName} ${e.packLabel} ${e.orderId ? "(one-time order)" : "extra"}`)].join(" · ");

/** Total quantity shown on the row (first item's unit when mixed, as in the design). */
export function totalQty(r: DeliveryRow): { qty: number; unit: string } {
  const first = r.lines[0];
  if (!first) return { qty: 0, unit: "" };
  const same = r.lines.filter((l) => l.unit === first.unit);
  return { qty: same.reduce((n, l) => n + lineQty(l), 0) + r.extras.filter((e) => e.unit === first.unit).reduce((n, e) => n + e.qty, 0), unit: first.unit };
}

export function changeChip(r: DeliveryRow): string | null {
  const l = r.lines.find((x) => x.delivered != null && x.delivered !== x.qty);
  if (l) return `Qty ${formatQty(l.qty)} ${l.unit} → ${formatQty(l.delivered!)} ${l.unit}`;
  if (r.extras.length) return `+${r.extras.map((e) => `${formatQty(e.qty)} ${e.unit} ${e.itemName}`).join(", ")} ${r.extras.every((e) => e.orderId) ? "one-time order" : "extra"}`;
  return null;
}

/** Pending first, then done, by flat; marked ones keep a stable order. */
export function sortRows(rows: DeliveryRow[]): DeliveryRow[] {
  const rank = (r: DeliveryRow) => (r.status === "pending" ? 0 : 1);
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.spot.localeCompare(b.spot, undefined, { numeric: true }) || a.customerName.localeCompare(b.customerName));
}

export function loadTotals(rows: DeliveryRow[]): { name: string; qty: number; unit: string }[] {
  const m = new Map<string, { name: string; qty: number; unit: string }>();
  for (const r of rows) {
    if (r.status === "skipped") continue;
    for (const l of [...r.lines, ...r.extras]) {
      const k = `${l.itemId}|${l.unit}`;
      const q = "delivered" in l ? lineQty(l as DeliveryLine) : l.qty;
      const cur = m.get(k) ?? { name: l.itemName, qty: 0, unit: l.unit };
      cur.qty = Math.round((cur.qty + q) * 1000) / 1000;
      m.set(k, cur);
    }
  }
  return [...m.values()];
}

export const timeOf = (t: unknown): string => {
  const d = (t as { toDate?: () => Date } | null)?.toDate?.();
  return d ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase() : "";
};

/** "Rahul marked Mr. Patil (A-104) delivered". One line of history for a log record. */
export function describeLog(e: DeliveryLogEntry): string {
  const who = e.role === "owner" ? `${e.byName} (owner)` : e.byName;
  if (e.kind === "takeover") return `${who} took over ${e.helperName ?? "a helper"}'s route`;
  if (e.kind === "giveback") return `${who} gave ${e.helperName ?? "a helper"}'s route back`;
  const verb = e.status === "delivered" ? "marked delivered" : e.status === "notDelivered" ? `marked not delivered${e.reason ? `: ${e.reason}` : ""}` : e.status === "pending" ? "put back to pending" : "changed the quantities of";
  if (e.kind === "bulk") return `${who} ${verb} for ${e.count ?? "several"} deliveries`;
  if (e.kind === "edit") return `${who} ${e.status ? `${verb} ${e.customerName ?? "a delivery"} and changed quantities` : `changed quantities for ${e.customerName ?? "a delivery"}`}${e.spot ? ` (${e.spot})` : ""}`;
  return `${who} ${verb} ${e.customerName ?? "a delivery"}${e.spot ? ` (${e.spot})` : ""}`;
}

