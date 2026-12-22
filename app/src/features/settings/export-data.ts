import { paiseText, safeRows, toCsv, type Area, type Customer, type Delivery } from "@doordelee/shared";
import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { MINUTE, readCache } from "@/lib/cache";
import { db } from "@/lib/firebase";

export type ExportKind = "customers" | "deliveries" | "bills" | "payments";
export type Range = { from: string; to: string };
export type Cell = string | number | null;
export type Table = { name: string; rows: Cell[][] };

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);
const PAGE = 500;
/** Most documents one export reads. A bigger range must be split (keeps one export well inside the daily 50,000 reads). */
export const EXPORT_MAX_DOCS = 10_000;
/** Ask for a confirmation above this many reads. */
export const EXPORT_WARN_READS = 1_000;
export const MAX_DELIVERY_DAYS = 93;

/** The query for one kind. Single-field ranges only (indexes are automatic): date, month or paidOn; customers by name. */
function source(bid: string, kind: ExportKind, r: Range): Query<DocumentData> {
  switch (kind) {
    case "customers":
      return query(col(bid, "customers"), orderBy("name"));
    case "deliveries":
      return query(col(bid, "deliveries"), where("date", ">=", r.from), where("date", "<=", r.to), orderBy("date"));
    case "bills":
      return query(col(bid, "bills"), where("month", ">=", r.from.slice(0, 7)), where("month", "<=", r.to.slice(0, 7)), orderBy("month"));
    case "payments":
      // Only payments carry paidOn, so this range returns payments and nothing else from the ledger.
      return query(col(bid, "ledger"), where("paidOn", ">=", r.from), where("paidOn", "<=", r.to), orderBy("paidOn"));
  }
}

export type Estimate = { rows: number; reads: number; extra: number };

/**
 * How many documents an export will read, before reading any: a count query (1 read per 1,000 matches). Bills and
 * payments also need customer names: those come from the customer list (cached 5 minutes), counted as extra reads.
 */
export async function estimate(bid: string, kind: ExportKind, r: Range): Promise<Estimate> {
  const rows = (await getCountFromServer(source(bid, kind, r))).data().count;
  let extra = 0;
  if (kind === "bills" || kind === "payments") {
    extra = readCache.has(`exportNames:${bid}`, 5 * MINUTE) ? 0 : (await getCountFromServer(col(bid, "customers"))).data().count;
  }
  return { rows, extra, reads: rows + extra };
}

async function loadAll(q: Query<DocumentData>, signal: { stop: boolean }, onRows: (n: number) => void): Promise<QueryDocumentSnapshot[]> {
  const out: QueryDocumentSnapshot[] = [];
  for (;;) {
    if (signal.stop) throw new Error("stopped");
    const snap = await getDocs(query(q, limit(PAGE), ...(out.length ? [startAfter(out.at(-1)!)] : [])));
    out.push(...snap.docs);
    onRows(out.length);
    if (snap.size < PAGE || out.length >= EXPORT_MAX_DOCS) break;
  }
  return out;
}

type Names = Map<string, { name: string; spot: string }>;
async function customerNames(bid: string, areas: (Area & { id: string })[], signal: { stop: boolean }): Promise<Names> {
  return readCache.get(`exportNames:${bid}`, 5 * MINUTE, async () => {
    const docs = await loadAll(query(col(bid, "customers"), orderBy("name")), signal, () => {});
    const m: Names = new Map();
    for (const d of docs) {
      const c = d.data() as Customer;
      m.set(d.id, { name: c.name, spot: spotOf(c, areas) });
    }
    return m;
  });
}
const spotOf = (c: Pick<Customer, "areaId" | "wingId" | "flat" | "houseNo">, areas: (Area & { id: string })[]) => {
  const a = areas.find((x) => x.id === c.areaId);
  const wing = a?.wings.find((w) => w.id === c.wingId)?.name;
  return c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? `House ${c.houseNo}` : "";
};

const when = (v: unknown) => {
  const ms = (v as { toMillis?: () => number } | null)?.toMillis?.();
  return ms ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "";
};

/** Reads one export (paginated, 500 at a time, stopped by `signal`) and returns a table with a header row. Amounts are in rupees. */
export async function buildExport(
  bid: string,
  kind: ExportKind,
  r: Range,
  areas: (Area & { id: string })[],
  signal: { stop: boolean },
  onRows: (n: number) => void,
): Promise<Table> {
  const docs = await loadAll(source(bid, kind, r), signal, onRows);
  const areaName = (id: unknown) => areas.find((a) => a.id === id)?.name ?? "";
  if (kind === "customers") {
    return {
      name: "Customers",
      rows: [
        ["Name", "Phone", "Society or area", "Flat or house", "Address", "Status", "Dues (₹)", "Oldest unpaid month", "Added by"],
        ...docs.map((d) => d.data() as Customer).filter((c) => c.status !== "removed").map((c) => [
          c.name, c.phone ?? "", areaName(c.areaId), spotOf(c, areas), c.address ?? "", c.status, paiseText(c.duePaise ?? 0), c.dueSince === "0000-00" ? "before the app" : (c.dueSince ?? ""), c.source ?? "",
        ]),
      ],
    };
  }
  if (kind === "deliveries") {
    return {
      name: "Deliveries",
      rows: [
        ["Date", "Customer", "Society or area", "Flat or house", "Status", "Items", "Extras", "Reason", "Note"],
        ...docs.map((d) => d.data() as Delivery).map((d) => [
          d.date,
          d.customerName,
          areaName(d.areaId),
          d.spot,
          d.status,
          d.lines.map((l) => `${l.itemName} ${l.packLabel} x ${l.packs}`).join(", "),
          (d.extras ?? []).map((l) => `${l.itemName} ${l.packLabel} x ${l.packs}`).join(", "),
          d.reason ?? "",
          d.note ?? "",
        ]),
      ],
    };
  }
  const names = await customerNames(bid, areas, signal);
  const who = (id: unknown) => names.get(String(id)) ?? { name: String(id ?? ""), spot: "" };
  if (kind === "bills") {
    return {
      name: "Bills",
      rows: [
        ["Month", "Customer", "Flat or house", "Charges (₹)", "Skipped days", "Sent"],
        ...docs.map((d) => d.data()).map((b) => [
          String(b.month), who(b.customerId).name, who(b.customerId).spot, paiseText(Number(b.charges) || 0), Array.isArray(b.skippedDays) ? b.skippedDays.join(" ") : "", when(b.sentAt),
        ]),
      ],
    };
  }
  return {
    name: "Payments",
    rows: [
      ["Date", "Customer", "Flat or house", "Amount (₹)", "Method", "Note"],
      ...docs.map((d) => d.data()).filter((p) => p.type === "payment").map((p) => [
        String(p.paidOn), who(p.customerId).name, who(p.customerId).spot, paiseText(Math.abs(Number(p.amountPaise) || 0)), String(p.method ?? ""), String(p.note ?? ""),
      ]),
    ],
  };
}

export const tableCsv = (t: Table) => toCsv(t.rows);

/** An .xlsx workbook with one sheet (SheetJS, loaded only now). Text cells are formula-safe. */
export async function tableXlsx(t: Table): Promise<Blob> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(safeRows(t.rows)), t.name);
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer;
  return new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
