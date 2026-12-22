import i18n from "i18next";
import { currentLang } from "@/i18n";
import { reasonLabel } from "@/components/app/status";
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
  [...r.lines.map((l) => `${l.itemName} ${l.packs > 1 ? `${l.packs} × ` : ""}${l.packLabel}`), ...r.extras.map((e) => `+ ${e.itemName} ${e.packLabel} ${e.orderId ? i18n.t("today:extraLine") : i18n.t("today:extra")}`)].join(" · ");

/** Total quantity shown on the row (first item's unit when mixed, as in the design). */
export function totalQty(r: DeliveryRow): { qty: number; unit: string } {
  const first = r.lines[0];
  if (!first) return { qty: 0, unit: "" };
  const same = r.lines.filter((l) => l.unit === first.unit);
  return { qty: same.reduce((n, l) => n + lineQty(l), 0) + r.extras.filter((e) => e.unit === first.unit).reduce((n, e) => n + e.qty, 0), unit: first.unit };
}

export function changeChip(r: DeliveryRow): string | null {
  const l = r.lines.find((x) => x.delivered != null && x.delivered !== x.qty);
  if (l) return i18n.t("today:qtyChip", { from: formatQty(l.qty), to: formatQty(l.delivered!), unit: l.unit });
  if (r.extras.length) return `+${r.extras.map((e) => `${formatQty(e.qty)} ${e.unit} ${e.itemName}`).join(", ")} ${r.extras.every((e) => e.orderId) ? i18n.t("today:oneTimeOrder") : i18n.t("today:extra")}`;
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

/** "6:41 AM" in the screen language with Latin digits. Pass a time zone to force it (the change history uses IST). */
export function clockTime(d: Date, timeZone?: string): string {
  const l = currentLang();
  return d.toLocaleTimeString(`${l === "en" ? "en-IN" : `${l}-IN`}-u-nu-latn`, { hour: "numeric", minute: "2-digit", hour12: true, timeZone }).toUpperCase();
}

export const timeOf = (t: unknown): string => {
  const d = (t as { toDate?: () => Date } | null)?.toDate?.();
  return d ? clockTime(d) : "";
};

/** "Rahul marked Mr. Patil (A-104) delivered". One line of history for a log record. */
export function describeLog(e: DeliveryLogEntry): string {
  const who = e.role === "owner" ? i18n.t("today:log.owner", { name: e.byName }) : e.byName;
  if (e.kind === "takeover") return i18n.t("today:log.tookOver", { who, helper: e.helperName ?? i18n.t("today:log.aHelper") });
  if (e.kind === "giveback") return i18n.t("today:log.gaveBack", { who, helper: e.helperName ?? i18n.t("today:log.aHelper") });
  const verb =
    e.status === "delivered"
      ? i18n.t("today:log.verbDelivered")
      : e.status === "notDelivered"
        ? e.reason ? i18n.t("today:log.verbNotDeliveredReason", { reason: reasonLabel(e.reason) }) : i18n.t("today:log.verbNotDelivered")
        : e.status === "pending"
          ? i18n.t("today:log.verbPending")
          : i18n.t("today:log.verbQty");
  const customer = e.customerName ?? i18n.t("today:log.aDelivery");
  const spot = e.spot ? i18n.t("today:log.spot", { spot: e.spot }) : "";
  if (e.kind === "bulk") return e.count != null ? i18n.t("today:log.bulk", { who, verb, count: e.count }) : i18n.t("today:log.bulkSeveral", { who, verb });
  if (e.kind === "edit") return (e.status ? i18n.t("today:log.editStatus", { who, verb, customer }) : i18n.t("today:log.editQty", { who, customer })) + spot;
  return i18n.t("today:log.mark", { who, verb, customer }) + spot;
}
