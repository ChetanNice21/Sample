/**
 * CSV / Excel import and export, pure logic (no Firestore): parsing, column guessing, per-row validation, duplicate
 * detection, batching with idempotent ids, and formula-safe CSV output. The app only reads the file and writes the batches.
 *
 * Import is create-only: it never edits an existing customer or any money record. Opening dues become `openingDue`
 * ledger entries (ids `open_{customerId}_1`), written through the ordinary ledger code in the same batch as the customer.
 */
import type { PlanLine, Schedule, ScheduleKind } from "./model";
import { chunks } from "./budget";

/** Rows imported per run (protects the free write quota: about 4 writes a row), and rows per Firestore batch. */
export const IMPORT_MAX_ROWS = 200;
export const IMPORT_BATCH_ROWS = 50;
/** A file bigger than this is refused (not read into memory row by row in the UI). */
export const IMPORT_FILE_MAX_ROWS = 5000;
/** Writes one imported row costs at most: customer, plan, opening-due entry, dues-cache update. */
export const WRITES_PER_IMPORT_ROW = 4;

// ---------- CSV ----------

/** Parses CSV text: BOM, quoted fields with commas, quotes ("") and line breaks, CRLF or LF, and , ; or tab delimiters. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const delim = [",", ";", "\t"].reduce((best, d) => (count(d) > count(best) ? d : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** A cell that a spreadsheet would run as a formula is prefixed with ' so it opens as text. Numbers are left alone. */
export function safeCell(v: string | number | null | undefined): string | number {
  if (v == null) return "";
  if (typeof v === "number") return v;
  // A plain number written as text ("-500.00", "+919800000001") is not a formula: leave it as is so it opens as a number.
  if (/^[+-]?\d+(\.\d+)?$/.test(v)) return v;
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

const csvField = (v: string | number): string => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV text (CRLF, UTF-8 BOM so Excel shows Hindi and Marathi names right), every text cell formula-safe. */
export function toCsv(rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  return "\ufeff" + rows.map((r) => r.map((v) => csvField(safeCell(v))).join(",")).join("\r\n") + "\r\n";
}

/** Rows ready for a worksheet: same formula-safe cells as the CSV. */
export const safeRows = (rows: readonly (readonly (string | number | null | undefined)[])[]) => rows.map((r) => r.map(safeCell));

/** Paise as "1234.50" (plain number text for spreadsheets). */
export const paiseText = (p: number) => (p / 100).toFixed(2);

// ---------- Columns ----------

export type ImportField = "name" | "phone" | "area" | "wing" | "flat" | "houseNo" | "item" | "pack" | "qty" | "schedule" | "openingDue";
export const IMPORT_FIELDS: readonly ImportField[] = ["name", "phone", "area", "wing", "flat", "houseNo", "item", "pack", "qty", "schedule", "openingDue"];
export const IMPORT_REQUIRED: readonly ImportField[] = ["name", "area"];
export const FIELD_LABEL: Record<ImportField, string> = {
  name: "Customer name",
  phone: "Phone number",
  area: "Society or area",
  wing: "Wing or building",
  flat: "Flat number",
  houseNo: "House or plot number",
  item: "Item (plan)",
  pack: "Pack size",
  qty: "Packs per delivery",
  schedule: "Schedule",
  openingDue: "Opening due (₹)",
};

const ALIASES: Record<ImportField, string[]> = {
  name: ["name", "customername", "customer", "fullname", "naam", "नाम"],
  phone: ["phone", "phoneno", "phonenumber", "mobile", "mobileno", "mobilenumber", "contact", "contactno", "whatsapp", "मोबाइल"],
  area: ["society", "area", "societyname", "societyorarea", "colony", "locality", "सोसायटी"],
  wing: ["wing", "wingname", "block", "tower", "wingorbuilding"],
  flat: ["flat", "flatno", "flatnumber", "unit", "apt", "room", "roomno", "फ्लॅट"],
  houseNo: ["house", "houseno", "housenumber", "plot", "plotno", "houseorplot"],
  item: ["item", "plan", "product", "order", "defaultorder"],
  pack: ["pack", "packsize", "size"],
  qty: ["qty", "quantity", "packs", "count", "numberofpacks", "packsperdelivery", "nos"],
  schedule: ["schedule", "days", "frequency", "delivery"],
  openingDue: ["openingdue", "due", "dues", "balance", "pending", "previousdue", "previousdues", "outstanding", "amountdue", "opening"],
};
/**
 * Compares names and flats: Unicode-normalised (NFKC: full-width digits, composed and decomposed Devanagari are the
 * same), lower case, letters, vowel signs (marks) and digits only, so "Wing-A", "wing a" and "WINGA" match, and
 * "नाम" never collapses to "नम".
 */
const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

/**
 * Guesses which column holds each field from the header names. Each column is used once; the owner can change any guess.
 */
export function guessMapping(headers: readonly string[]): Partial<Record<ImportField, number>> {
  const heads = headers.map(norm);
  const out: Partial<Record<ImportField, number>> = {};
  const used = new Set<number>();
  // Exact header matches first, then headers that contain an alias, so "Flat No" beats "Flat" inside "Flat/House".
  for (const exact of [true, false]) {
    for (const f of IMPORT_FIELDS) {
      if (out[f] !== undefined) continue;
      const i = heads.findIndex((h, idx) => !used.has(idx) && h !== "" && ALIASES[f].some((a) => (exact ? h === norm(a) : h.includes(norm(a)) && norm(a).length >= 4)));
      if (i >= 0) {
        out[f] = i;
        used.add(i);
      }
    }
  }
  return out;
}

// ---------- Cell parsing ----------

/** Indian mobile numbers: spaces, dashes, +91, 91 and a leading 0 are accepted; the stored value is the 10 digits. */
export function normalizePhone(raw: string): { ok: true; phone: string | null } | { ok: false } {
  let s = raw.trim().replace(/\.0+$/, "");
  if (s === "") return { ok: true, phone: null };
  s = s.replace(/[\s\-().]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (/^\d+$/.test(s)) {
    if (s.length === 12 && s.startsWith("91")) s = s.slice(2);
    else if (s.length === 11 && s.startsWith("0")) s = s.slice(1);
    else if (s.length === 13 && s.startsWith("091")) s = s.slice(3);
    else if (s.length === 14 && s.startsWith("0091")) s = s.slice(4);
  }
  return /^[6-9]\d{9}$/.test(s) ? { ok: true, phone: s } : { ok: false };
}

/** "₹1,200", "1200.5", "1,20,000.00" to whole paise. Blank or 0 is no due; negative or anything else is invalid. */
export function parseDuePaise(raw: string): { ok: true; paise: number | null } | { ok: false } {
  const s = raw.replace(/[₹,\s]|rs\.?|inr/gi, "");
  if (s === "") return { ok: true, paise: null };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false };
  const [r, p = ""] = s.split(".");
  const paise = Number(r) * 100 + Number(p.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise) || paise > 10_000_000_00) return { ok: false };
  return { ok: true, paise: paise === 0 ? null : paise };
}

const SCHEDULES: Record<string, ScheduleKind> = {
  daily: "daily", everyday: "daily", day: "daily",
  alternate: "alternate", alternatedays: "alternate", alternateday: "alternate", everyotherday: "alternate",
  weekdays: "weekdays", weekday: "weekdays",
  sundays: "sundays", sunday: "sundays", sundaysonly: "sundays",
};

// ---------- Validation ----------

export interface ImportArea {
  id: string;
  name: string;
  kind: "society" | "houses";
  wings: { id: string; name: string }[];
}
export interface ImportItem {
  id: string;
  name: string;
  active: boolean;
  packSizes: { id: string; label: string; qty: number }[];
}
export interface ImportContext {
  areas: ImportArea[];
  items: ImportItem[];
}
export type ImportMapping = Partial<Record<ImportField, number>>;

export interface ImportCustomer {
  name: string;
  phone: string | null;
  areaId: string;
  wingId: string | null;
  flat: string | null;
  houseNo: string | null;
  address: null;
}

export type RowStatus = "ok" | "invalid" | "duplicateInFile" | "existing" | "later";

export interface ImportRow {
  /** 1-based line in the file, counting the header (so it matches what the owner sees in the sheet). */
  line: number;
  raw: string[];
  status: RowStatus;
  problems: string[];
  customer?: ImportCustomer;
  schedule?: Schedule;
  items?: PlanLine[];
  duePaise?: number | null;
  key?: string;
  id?: string;
}

/**
 * A cell as text: control characters, zero-width spaces and stray BOMs become spaces, runs of spaces collapse, and the
 * apostrophe our own exports put before a formula-like cell ("'+91...", "'=x") is taken off again, so an exported
 * file imports back as it was. ZWJ and ZWNJ stay (Marathi and Hindi spelling uses them).
 */
const clean = (s: string | undefined) =>
  // eslint-disable-next-line no-control-regex -- stripping control characters is the point
  (s ?? "").replace(/[\u0000-\u001f\u007f\u200b\u2060\ufeff]/g, " ").replace(/\s+/g, " ").trim().replace(/^'(?=[=+\-@])/, "");
const wingNorm = (s: string) => norm(s.replace(/^\s*(wing|block|tower|building)\s+/i, ""));

/** The address that makes two rows the same customer: society + wing + flat, or area + house. Case and spacing do not matter. */
export function addressKey(c: { areaId: string; wingId: string | null; flat: string | null; houseNo: string | null }): string {
  return c.houseNo ? `${c.areaId}|h|${norm(c.houseNo)}` : `${c.areaId}|${c.wingId ?? ""}|${norm(c.flat ?? "")}`;
}

/** A readable, collision-free customer id from the address, so running the same file again hits the same documents. */
export function importId(c: { areaId: string; wingId: string | null; flat: string | null; houseNo: string | null }): string {
  const enc = (p: string) => encodeURIComponent(p).replace(/%/g, ".").replace(/\*/g, ".2A");
  return c.houseNo ? `imp_${enc(c.areaId)}~h~${enc(norm(c.houseNo))}` : `imp_${enc(c.areaId)}~${enc(c.wingId ?? "")}~${enc(norm(c.flat ?? ""))}`;
}

const cell = (r: readonly string[], m: ImportMapping, f: ImportField) => (m[f] === undefined ? "" : clean(r[m[f]!]));

/** The society or area a cell names (same matching everywhere: case, spaces and punctuation do not matter). */
export function findArea<A extends { name: string }>(areas: readonly A[], text: string): A | undefined {
  const t = norm(clean(text));
  return t ? areas.find((a) => norm(a.name) === t) : undefined;
}

/**
 * The ids of the societies the file names, matched exactly as `validateRows` matches them, so the duplicate check
 * reads the existing customers of every society a row will be added to (and of no other).
 */
export function fileAreaIds(rows: readonly string[][], mapping: ImportMapping, areas: readonly { id: string; name: string }[]): string[] {
  const ids = new Set<string>();
  for (const r of rows) {
    const a = findArea(areas, cell(r, mapping, "area"));
    if (a) ids.add(a.id);
  }
  return [...ids];
}

/**
 * Checks every data row (the header is not included in `rows`; `firstLine` is the file line of rows[0], normally 2).
 * `existing` holds the address keys of the customers already in this business. Nothing here touches the database.
 */
export function validateRows(rows: readonly string[][], mapping: ImportMapping, ctx: ImportContext, existing: ReadonlySet<string>, firstLine = 2): ImportRow[] {
  const seen = new Map<string, number>();
  let okCount = 0;
  return rows.map((raw, i) => {
    const line = firstLine + i;
    const problems: string[] = [];
    const get = (f: ImportField) => cell(raw, mapping, f);

    const name = get("name");
    if (name.length < 2) problems.push("Name is missing or too short");
    else if (name.length > 80) problems.push("Name is longer than 80 characters");

    const ph = normalizePhone(get("phone"));
    if (!ph.ok) problems.push("Phone number is not a valid 10-digit Indian mobile number");

    const areaText = get("area");
    const area = findArea(ctx.areas, areaText);
    if (!areaText) problems.push("Society or area is missing");
    else if (!area) problems.push(`"${areaText}" is not one of your societies or areas (add it in setup first)`);

    let wingId: string | null = null;
    let flat: string | null = null;
    let houseNo: string | null = null;
    if (area) {
      const wingText = get("wing");
      if (area.kind === "society") {
        if (area.wings.length > 0) {
          const w = wingText ? area.wings.find((x) => wingNorm(x.name) === wingNorm(wingText)) : undefined;
          if (!wingText) problems.push("Wing or building is missing");
          else if (!w) problems.push(`Wing "${wingText}" is not listed for ${area.name}`);
          else wingId = w.id;
        }
        const f = get("flat");
        if (!f) problems.push("Flat number is missing");
        else if (f.length > 20) problems.push("Flat number is too long");
        else flat = f;
      } else {
        const h = get("houseNo") || get("flat");
        if (!h) problems.push("House or plot number is missing");
        else if (h.length > 20) problems.push("House or plot number is too long");
        else houseNo = h;
      }
    }

    // Plan: one item per row (blank = customer only).
    let items: PlanLine[] | undefined;
    const itemText = get("item");
    if (itemText) {
      const item = ctx.items.find((x) => x.active && norm(x.name) === norm(itemText));
      if (!item) problems.push(`Item "${itemText}" is not one of your active items`);
      else if (item.packSizes.length === 0) problems.push(`${item.name} has no pack size yet`);
      else {
        const packText = get("pack");
        const pk = packText
          ? item.packSizes.find((p) => norm(p.label) === norm(packText) || (/^\d+(\.\d+)?$/.test(packText) && p.qty === Number(packText)))
          : item.packSizes[0];
        const qtyText = get("qty");
        const qty = qtyText === "" ? 1 : /^\d+$/.test(qtyText) ? Number(qtyText) : NaN;
        if (!pk) problems.push(`Pack size "${packText}" is not set up for ${item.name}`);
        else if (!(qty >= 1 && qty <= 50)) problems.push("Packs per delivery must be a whole number from 1 to 50");
        else items = [{ itemId: item.id, packSizeId: pk.id, qty }];
      }
    }
    let schedule: Schedule = { kind: "daily" };
    const schedText = get("schedule");
    if (schedText) {
      const k = SCHEDULES[norm(schedText)];
      if (!k) problems.push(`Schedule "${schedText}" is not one of daily, alternate days, weekdays, sundays`);
      else schedule = { kind: k };
    }

    const due = parseDuePaise(get("openingDue"));
    if (!due.ok) problems.push("Opening due is not an amount like 1200 or 1,200.50");

    if (problems.length || !area || !ph.ok || !due.ok) return { line, raw: [...raw], status: "invalid" as const, problems };

    const customer: ImportCustomer = { name, phone: ph.phone, areaId: area.id, wingId, flat, houseNo, address: null };
    const key = addressKey(customer);
    const base = { line, raw: [...raw], customer, schedule, items: items ?? [], duePaise: due.paise, key, id: importId(customer) };
    if (existing.has(key)) return { ...base, status: "existing" as const, problems: ["A customer already lives at this address (left unchanged)"] };
    const first = seen.get(key);
    if (first !== undefined) return { ...base, status: "duplicateInFile" as const, problems: [`Same address as row ${first}`] };
    seen.set(key, line);
    okCount++;
    if (okCount > IMPORT_MAX_ROWS) return { ...base, status: "later" as const, problems: [`Over the ${IMPORT_MAX_ROWS}-row limit for one run: import the file again afterwards`] };
    return { ...base, status: "ok" as const, problems: [] };
  });
}

export interface ImportSummary {
  total: number;
  add: number;
  invalid: number;
  duplicateInFile: number;
  existing: number;
  later: number;
  withDues: number;
  /** Most writes the run can make. */
  writes: number;
}
export function summarize(rows: readonly ImportRow[]): ImportSummary {
  const s: ImportSummary = { total: rows.length, add: 0, invalid: 0, duplicateInFile: 0, existing: 0, later: 0, withDues: 0, writes: 0 };
  for (const r of rows) {
    if (r.status === "ok") {
      s.add++;
      if (r.duePaise) s.withDues++;
      s.writes += 1 + (r.items?.length ? 1 : 0) + (r.duePaise ? 2 : 0);
    } else if (r.status === "invalid") s.invalid++;
    else if (r.status === "duplicateInFile") s.duplicateInFile++;
    else if (r.status === "existing") s.existing++;
    else s.later++;
  }
  return s;
}

/** The rows the owner should look at: everything that will not be added, with the reason, as a downloadable CSV. */
export function problemRowsCsv(headers: readonly string[], rows: readonly ImportRow[]): string {
  return toCsv([
    [...headers, "Row in file", "Status", "Problem"],
    ...rows.filter((r) => r.status !== "ok").map((r) => [...r.raw, r.line, STATUS_TEXT[r.status], r.problems.join("; ")]),
  ]);
}
export const STATUS_TEXT: Record<RowStatus, string> = {
  ok: "Will be added",
  invalid: "Invalid",
  duplicateInFile: "Duplicate in file",
  existing: "Already a customer",
  later: "Next run",
};

export const IMPORT_TEMPLATE_CSV = toCsv([
  ["Customer name", "Phone", "Society", "Wing", "Flat", "Item", "Pack size", "Packs", "Schedule", "Opening due"],
  ["Mr. Patil", "98765 43210", "Green Valley", "Wing A", "302", "Milk - Cow", "1 L", 1, "Daily", 1200],
]);

// ---------- Batches ----------

export interface ImportWrite {
  id: string;
  line: number;
  customer: ImportCustomer;
  schedule: Schedule;
  items: PlanLine[];
  /** Becomes one `openingDue` ledger entry `open_{id}_1` with period "before". */
  duePaise: number | null;
}

/** The rows to add, in file order, split into batches small enough for one Firestore commit (and a quick retry). */
export function planBatches(rows: readonly ImportRow[], size = IMPORT_BATCH_ROWS): ImportWrite[][] {
  const writes: ImportWrite[] = rows
    .filter((r) => r.status === "ok" && r.customer && r.id)
    .map((r) => ({ id: r.id!, line: r.line, customer: r.customer!, schedule: r.schedule ?? { kind: "daily" }, items: r.items ?? [], duePaise: r.duePaise ?? null }));
  return chunks(writes, size);
}

/** The id of the opening-due ledger entry for an imported customer (deterministic, so a retry cannot double it). */
export const importDueEntryId = (customerId: string) => `open_${customerId}_1`;
