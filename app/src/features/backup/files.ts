import { backupCounts, tsMillis, validateBackup, type BackupFile, type Doc } from "@doordelee/shared";
import { format } from "@/i18n/date";

/**
 * Backup files: the JSON (the restorable copy, gzip-compressed on Drive with the browser's own CompressionStream)
 * and an Excel workbook for people (SheetJS, loaded only when a backup is made). No server, no Storage.
 */
export const JSON_MIME = "application/json";
export const GZIP_MIME = "application/gzip";
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function pipe(data: BlobPart, stream: CompressionStream | DecompressionStream): Promise<Blob> {
  return new Response(new Blob([data]).stream().pipeThrough(stream)).blob();
}
export const gzip = async (text: string) => new Blob([await pipe(text, new CompressionStream("gzip"))], { type: GZIP_MIME });

/** Reads a backup from bytes: plain JSON or gzip (first bytes 1f 8b). Throws a readable message when it is not one. */
export async function parseBackupBytes(buf: ArrayBuffer): Promise<{ file: BackupFile; warnings: string[] }> {
  const head = new Uint8Array(buf.slice(0, 2));
  let text: string;
  try {
    text = head[0] === 0x1f && head[1] === 0x8b ? await (await pipe(buf, new DecompressionStream("gzip"))).text() : new TextDecoder().decode(buf);
  } catch {
    throw new Error("The file could not be opened. Is it a DoorDelee backup?");
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("This is not a DoorDelee backup file (it is not JSON).");
  }
  const r = validateBackup(json);
  if (!r.ok) throw new Error(r.errors.join(" "));
  return { file: r.file, warnings: r.warnings };
}

/** "DoorDelee Sharma Dairy 2026-12-21 2130" */
export function backupBaseName(f: Pick<BackupFile, "businessName" | "takenAt" | "kind">): string {
  const name = f.businessName.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 40) || "business";
  return `DoorDelee ${name} ${format(new Date(f.takenAt), "yyyy-MM-dd HHmm")}${f.kind === "safety" ? " before restore" : ""}`;
}

export function saveToDevice(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---------- Excel ----------

const rupees = (paise: unknown) => (typeof paise === "number" ? Math.round(paise) / 100 : null);
const when = (v: unknown) => {
  const ms = tsMillis(v);
  return ms == null ? "" : format(new Date(ms), "yyyy-MM-dd HH:mm");
};
const str = (v: unknown) => (v == null ? "" : typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(v));
const rows = (m: Record<string, Doc> | undefined) => Object.entries(m ?? {});
/** Deliveries in the workbook: the last 62 days (the JSON holds them all). */
const DELIVERY_DAYS = 62;

/** One workbook a person can read: customers with dues, plans, items and rates, the ledger, bills, recent deliveries. */
export async function buildWorkbook(f: BackupFile): Promise<Blob> {
  const XLSX = await import("xlsx");
  const c = f.collections;
  const areaName = (id: unknown) => (typeof id === "string" ? str(c.areas?.[id]?.name) || id : "");
  const custName = (id: unknown) => (typeof id === "string" ? str(c.customers?.[id]?.name) || id : "");
  const item = (id: unknown) => (typeof id === "string" ? c.items?.[id] : undefined);
  const itemName = (id: unknown) => str(item(id)?.name) || str(id);
  const packLabel = (itemId: unknown, packId: unknown) => {
    const packs = (item(itemId)?.packSizes ?? []) as { id: string; label: string }[];
    return packs.find((p) => p.id === packId)?.label ?? str(packId);
  };
  const counts = backupCounts(f);
  const cutoff = new Date(Date.parse(f.takenAt) - DELIVERY_DAYS * 86400_000).toISOString().slice(0, 10);

  const sheets: [string, (string | number | null)[][]][] = [
    ["About", [
      ["Business", f.businessName],
      ["Backup taken", format(new Date(f.takenAt), "yyyy-MM-dd HH:mm")],
      ["Kind", f.kind],
      ["Customers", counts.customers],
      ["Deliveries", counts.deliveries],
      ["Bills", counts.bills],
      ["Ledger entries", counts.ledger],
      ["Note", `To restore, use the JSON backup in the app (Settings > Backup and restore). Deliveries here are the last ${DELIVERY_DAYS} days; the JSON has all of them. Amounts are in rupees.`],
    ]],
    ["Customers", [["Name", "Phone", "Area", "Flat or house", "Status", "Dues (₹)", "Due since"], ...rows(c.customers).map(([, d]) => [
      str(d.name), str(d.phone), areaName(d.areaId), str(d.flat ?? d.houseNo), str(d.status), rupees(d.duePaise), d.dueSince === "0000-00" ? "before the app" : str(d.dueSince),
    ])]],
    ["Plans", [["Customer", "From", "Schedule", "Items"], ...rows(c.plans).map(([, d]) => [
      custName(d.customerId), str(d.effectiveFrom), str((d.schedule as { kind?: string } | undefined)?.kind),
      ((d.items ?? []) as { itemId: string; packSizeId: string; qty: number }[]).map((l) => `${itemName(l.itemId)} ${packLabel(l.itemId, l.packSizeId)} × ${l.qty}`).join(", "),
    ])]],
    ["Items", [["Name", "Unit", "Kind", "Pack sizes", "Active"], ...rows(c.items).map(([, d]) => [
      str(d.name), str(d.unit), str(d.kind), ((d.packSizes ?? []) as { label: string }[]).map((p) => p.label).join(", "), str(d.active),
    ])]],
    ["Rates", [["Item", "Pack", "Rate (₹)", "From", "Days"], ...rows(c.rates).map(([, d]) => [
      itemName(d.itemId), packLabel(d.itemId, d.packSizeId), rupees(d.amount), str(d.effectiveFrom), Array.isArray(d.weekdays) ? d.weekdays.join(" ") : d.cleared ? "ended" : "all",
    ])]],
    ["Ledger", [["Recorded", "Customer", "Type", "Period", "Amount (₹)", "Method", "Note", "Id"], ...rows(c.ledger)
      .sort(([, a], [, b]) => (tsMillis(a.createdAt) ?? 0) - (tsMillis(b.createdAt) ?? 0))
      .map(([id, d]) => [when(d.createdAt), custName(d.customerId), str(d.type), str(d.period), rupees(d.amountPaise), str(d.method), str(d.note), id])]],
    ["Bills", [["Customer", "Month", "Charges (₹)", "Sent"], ...rows(c.bills).map(([, d]) => [custName(d.customerId), str(d.month), rupees(d.charges), when(d.sentAt)])]],
    ["Deliveries", [["Date", "Customer", "Spot", "Status", "Items", "Reason", "Note"], ...rows(c.deliveries)
      .filter(([, d]) => typeof d.date === "string" && d.date >= cutoff)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, d]) => [
        str(d.date), str(d.customerName) || custName(d.customerId), str(d.spot), str(d.status),
        ((d.lines ?? []) as { itemName: string; packLabel: string; packs: number }[]).map((l) => `${l.itemName} ${l.packLabel} × ${l.packs}`).join(", "),
        str(d.reason), str(d.note),
      ])]],
    ["Holidays", [["Date", "Kind", "Item"], ...rows(c.holidays).map(([, d]) => [str(d.date), str(d.kind), d.itemId ? itemName(d.itemId) : "all"])]],
  ];

  const wb = XLSX.utils.book_new();
  for (const [name, data] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), name);
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer;
  return new Blob([out], { type: XLSX_MIME });
}
