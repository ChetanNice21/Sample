/**
 * Backup and restore without Cloud Functions or Storage (Phase 2 Step 7). Pure logic, shared and unit-tested:
 * the file format and its versioning, how a backup is built on top of the previous one (so a daily backup reads only
 * what changed), which old backup files to delete, and how a restore turns a backup into writes the security rules
 * accept (vendor isolation, create-only money records, dues caches recomputed from the ledger).
 *
 * Values are stored JSON-safe: a Firestore Timestamp becomes `{ "$ts": [seconds, nanoseconds] }`.
 */
import { dueFields, duesFromLedger, ledgerEntryError, sameDues, type DuesCache, type LedgerEntryLike, type LedgerType } from "./ledger";

export const BACKUP_FORMAT = "doordelee-backup";
/** Bump when the file layout changes; `migrateBackup` must then read every older version. */
export const BACKUP_VERSION = 1;
/** Bump when the collection list or a refresh rule changes: the next backup then re-reads everything once. */
export const BACKUP_SPEC_VERSION = 1;

export type BackupKind = "manual" | "auto" | "safety";
export type Doc = Record<string, unknown>;
export type DocMap = Record<string, Doc>;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  specVersion: number;
  backupId: string;
  businessId: string;
  businessName: string;
  demo: boolean;
  kind: BackupKind;
  /** ISO time the reads finished. */
  takenAt: string;
  /** The business-timezone day of `takenAt` (YYYY-MM-DD): retention works per day. */
  day: string;
  /** Firestore reads this backup cost, and whether it was built on the previous backup. */
  reads: number;
  incremental: boolean;
  business: Doc;
  collections: Record<string, DocMap>;
}

// ---------- Collections ----------

/**
 * How each collection is refreshed when a backup is built on the previous one:
 * - full: read whole every time (small or freely edited lists).
 * - window: docs whose `field` (YYYY-MM-DD) is on or after today − days are re-read; older ones are copied from the
 *   previous backup (they no longer change).
 * - since: docs whose timestamp fields changed after the previous backup (minus a margin) are re-read and replace the
 *   old copy; the rest are copied. Only for collections whose docs are never deleted.
 *
 * How a restore treats each collection:
 * - upsert: owner-managed, written back as in the backup.
 * - createOnly: money and rate history; only missing docs are created (the rules forbid changes).
 * - deliveries: created when missing, otherwise rewritten with the existing `builtAt` (the rules forbid changing it).
 * - no: customers' own records (claims, complaints, one-time orders) and memberships: the rules let only the
 *   customer or the join flow write them, so they are kept as they are.
 */
/**
 * since: docs whose `fields` are at or after the previous backup minus a margin (SINCE_MARGIN_DAYS, or `margins[field]`)
 * are re-read. A shorter margin suits fields that are rarely written late (free-plan reads, docs/FREE_PLAN_BUDGET.md).
 */
export type Refresh = { kind: "full" } | { kind: "window"; field: string; days: number } | { kind: "since"; fields: string[]; margins?: Record<string, number> };
export type RestoreMode = "upsert" | "createOnly" | "deliveries" | "no";
export interface CollectionSpec {
  name: string;
  label: string;
  refresh: Refresh;
  restore: RestoreMode;
}

const full: Refresh = { kind: "full" };
export const BACKUP_COLLECTIONS: readonly CollectionSpec[] = [
  { name: "public", label: "Public profile", refresh: full, restore: "upsert" },
  { name: "items", label: "Items", refresh: full, restore: "upsert" },
  { name: "itemCosts", label: "Purchase costs", refresh: full, restore: "upsert" },
  { name: "areas", label: "Areas", refresh: full, restore: "upsert" },
  { name: "rates", label: "Rates", refresh: full, restore: "createOnly" },
  { name: "customers", label: "Customers", refresh: full, restore: "upsert" },
  { name: "plans", label: "Plans", refresh: full, restore: "upsert" },
  { name: "pauses", label: "Pauses", refresh: full, restore: "upsert" },
  { name: "holidays", label: "Holidays", refresh: full, restore: "upsert" },
  { name: "offers", label: "Offers", refresh: full, restore: "upsert" },
  { name: "members", label: "Staff and owner", refresh: full, restore: "no" },
  // Never restored and one per joiner (grows with customers): re-read only new or decided ones. A withdrawn request
  // stays in later backups until the next full one, which is harmless because restore never writes join requests.
  { name: "joinRequests", label: "Join requests", refresh: { kind: "since", fields: ["createdAt", "decidedAt"] }, restore: "no" },
  { name: "orderChanges", label: "Order changes", refresh: { kind: "window", field: "date", days: 3 }, restore: "upsert" },
  { name: "oneTimeOrders", label: "One-time orders", refresh: { kind: "window", field: "date", days: 3 }, restore: "no" },
  { name: "dailySummaries", label: "Daily summaries", refresh: { kind: "window", field: "date", days: 7 }, restore: "upsert" },
  // builtAt: the sheet is built by the owner's device, normally online; a late-synced build that is then marked or edited
  // is caught by markedAt/editedAt (3-day margin). A 1-day margin on builtAt saves ~2 days of delivery reads a backup.
  { name: "deliveries", label: "Deliveries", refresh: { kind: "since", fields: ["builtAt", "markedAt", "editedAt"], margins: { builtAt: 1 } }, restore: "deliveries" },
  { name: "ledger", label: "Ledger entries", refresh: { kind: "since", fields: ["createdAt"] }, restore: "createOnly" },
  { name: "bills", label: "Bills", refresh: { kind: "since", fields: ["createdAt", "sentAt"] }, restore: "createOnly" },
  { name: "paymentClaims", label: "Payment claims", refresh: { kind: "since", fields: ["createdAt", "decidedAt"] }, restore: "no" },
  { name: "complaints", label: "Not received complaints", refresh: { kind: "since", fields: ["createdAt", "decidedAt"] }, restore: "no" },
];
const SPEC = new Map(BACKUP_COLLECTIONS.map((s) => [s.name, s]));

/** Business doc fields a restore never writes: identity, flags the rules protect, and backup bookkeeping. */
export const BUSINESS_KEEP_FIELDS = [
  "ownerUid", "businessId", "demo", "createdAt", "duesCacheV", "closedThrough", "joinCodes", "backupOnOpen",
  "lastBackupAt", "lastBackupId", "lastBackupFileId", "lastBackupReads", "lastBackupKind", "backupFolderId", "lastRestoreAt",
] as const;

/** A previous backup is used as the base only while its margins are safe: at most this many days old. */
export const INCREMENTAL_MAX_AGE_DAYS = 40;
/** "since" refreshes look this far before the previous backup, for offline writes that synced late. */
export const SINCE_MARGIN_DAYS = 3;

// ---------- Values ----------

type TsLike = { seconds: number; nanoseconds: number; toMillis: () => number };
const isTs = (v: unknown): v is TsLike =>
  !!v && typeof v === "object" && typeof (v as TsLike).toMillis === "function" && typeof (v as TsLike).seconds === "number" && typeof (v as TsLike).nanoseconds === "number";
const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};
export const isEncodedTs = (v: unknown): v is { $ts: [number, number] } =>
  isPlain(v) && Object.keys(v).length === 1 && Array.isArray(v.$ts) && v.$ts.length === 2 && v.$ts.every((n) => Number.isInteger(n));

/** Firestore data to JSON-safe data. Throws on types a backup cannot hold (references, bytes, geo points). */
export function encodeValue(v: unknown): unknown {
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error("A number in the data is not finite");
    return v;
  }
  if (v === undefined) return undefined;
  if (isTs(v)) return { $ts: [v.seconds, v.nanoseconds] };
  if (v instanceof Date) {
    const ms = v.getTime();
    return { $ts: [Math.floor(ms / 1000), (ms % 1000 + 1000) % 1000 * 1e6] };
  }
  if (Array.isArray(v)) return v.map((x) => encodeValue(x) ?? null);
  if (isPlain(v)) {
    if ("$ts" in v) throw new Error("A field named $ts cannot be backed up");
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const e = encodeValue(x);
      if (e !== undefined) out[k] = e;
    }
    return out;
  }
  throw new Error("Unsupported value in the data");
}
export const encodeDoc = (d: Doc): Doc => encodeValue(d) as Doc;

/** JSON-safe data back to Firestore values; `ts` builds a Timestamp from seconds and nanoseconds. */
export function decodeValue<T>(v: unknown, ts: (seconds: number, nanoseconds: number) => T): unknown {
  if (Array.isArray(v)) return v.map((x) => decodeValue(x, ts));
  if (isEncodedTs(v)) return ts(v.$ts[0], v.$ts[1]);
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decodeValue(x, ts)]));
  return v;
}

/** Milliseconds of an encoded timestamp, or null. */
export const tsMillis = (v: unknown): number | null => (isEncodedTs(v) ? v.$ts[0] * 1000 + Math.floor(v.$ts[1] / 1e6) : null);

/** JSON with sorted keys, so two docs compare equal whatever order their fields came in. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}
const same = (a: unknown, b: unknown) => stableJson(a) === stableJson(b);

// ---------- Building a backup on the previous one ----------

export type BaseCheck = { ok: true } | { ok: false; reason: string };

/** Whether `prev` can be the base of a new backup of `businessId` taken at `now`. */
export function canBuildOn(prev: BackupFile | null | undefined, businessId: string, now: Date): BaseCheck {
  if (!prev) return { ok: false, reason: "no previous backup" };
  if (prev.businessId !== businessId) return { ok: false, reason: "previous backup is of another business" };
  if (prev.version !== BACKUP_VERSION || prev.specVersion !== BACKUP_SPEC_VERSION) return { ok: false, reason: "previous backup is from another app version" };
  const at = Date.parse(prev.takenAt);
  if (!Number.isFinite(at)) return { ok: false, reason: "previous backup has no time" };
  if (at > now.getTime() + 3600_000) return { ok: false, reason: "previous backup is dated in the future" };
  if (now.getTime() - at > INCREMENTAL_MAX_AGE_DAYS * 86400_000) return { ok: false, reason: "previous backup is too old" };
  return { ok: true };
}

/** The YYYY-MM-DD lower bound of a window refresh: `days` before today. */
export function windowStart(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/** The time after which "since" refreshes re-read docs. */
export const sinceStart = (prevTakenAt: string, marginDays: number = SINCE_MARGIN_DAYS): Date => new Date(Date.parse(prevTakenAt) - marginDays * 86400_000);

/** Window refresh: the previous copy of docs before `from`, plus every doc re-read from `from` on. */
export function mergeWindow(prev: DocMap, fresh: DocMap, field: string, from: string): DocMap {
  const out: DocMap = {};
  for (const [id, d] of Object.entries(prev)) {
    const k = d[field];
    if (typeof k === "string" && k >= from) continue; // re-read (or deleted since)
    out[id] = d;
  }
  return Object.assign(out, fresh);
}

/** Since refresh: the previous copy, with every re-read doc replacing its old version. */
export const mergeSince = (prev: DocMap, fresh: DocMap): DocMap => ({ ...prev, ...fresh });

// ---------- File checks ----------

export type ValidateResult = { ok: true; file: BackupFile; warnings: string[] } | { ok: false; errors: string[] };

/** Older file versions are upgraded here, one step at a time. Version 1 is the first. */
export function migrateBackup(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

const ID_RE = /^[^/]{1,1500}$/;

/**
 * Checks a backup file before it is previewed or restored: format and version, one business throughout (vendor
 * isolation), known collections, and money entries the rules would accept. Any error refuses the whole file.
 */
export function validateBackup(input: unknown): ValidateResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isPlain(input) || input.format !== BACKUP_FORMAT) return { ok: false, errors: ["This is not a DoorDelee backup file."] };
  if (typeof input.version !== "number" || !Number.isInteger(input.version) || input.version < 1) return { ok: false, errors: ["The backup file has no version."] };
  if (input.version > BACKUP_VERSION) return { ok: false, errors: ["This backup was made by a newer version of the app. Update the app, then try again."] };
  const raw = migrateBackup(input);
  const bid = raw.businessId;
  if (typeof bid !== "string" || !ID_RE.test(bid)) return { ok: false, errors: ["The backup file has no business."] };
  if (raw.demo === true) return { ok: false, errors: ["This is a backup of sample data. Sample data cannot be restored."] };
  if (typeof raw.takenAt !== "string" || !Number.isFinite(Date.parse(raw.takenAt))) errors.push("The backup file has no date.");
  if (!isPlain(raw.business)) errors.push("The business details are missing.");
  else if (raw.business.demo === true) return { ok: false, errors: ["This is a backup of sample data. Sample data cannot be restored."] };
  if (!isPlain(raw.collections)) return { ok: false, errors: [...errors, "The backup file has no data."] };

  const cols = raw.collections;
  for (const [name, docs] of Object.entries(cols)) {
    if (!SPEC.has(name)) {
      warnings.push(`Unknown part "${name}" is ignored.`);
      continue;
    }
    if (!isPlain(docs)) {
      errors.push(`${name}: not a list of records.`);
      continue;
    }
    for (const [id, d] of Object.entries(docs)) {
      if (!ID_RE.test(id)) errors.push(`${name}: bad record id.`);
      if (!isPlain(d)) {
        errors.push(`${name}/${id}: not a record.`);
        continue;
      }
      if ("businessId" in d && d.businessId !== bid) errors.push(`${name}/${id} belongs to another business.`);
    }
  }
  const ledger = (isPlain(cols.ledger) ? cols.ledger : {}) as DocMap;
  const customers = (isPlain(cols.customers) ? cols.customers : {}) as DocMap;
  for (const [id, e] of Object.entries(ledger)) {
    if (!isPlain(e)) continue;
    const err = ledgerEntryError({ type: e.type as LedgerType, amountPaise: e.amountPaise as number, period: e.period as string });
    if (err || !["bill", "payment", "openingDue", "adjustment", "reversal"].includes(e.type as string)) errors.push(`Ledger entry ${id}: ${err ?? "unknown type"}.`);
    if (typeof e.customerId !== "string") errors.push(`Ledger entry ${id}: no customer.`);
    else if (!customers[e.customerId]) warnings.push(`Ledger entry ${id} is for a customer who is not in the backup.`);
  }
  const bills = (isPlain(cols.bills) ? cols.bills : {}) as DocMap;
  for (const [id, b] of Object.entries(bills)) {
    if (!isPlain(b)) continue;
    if (typeof b.charges !== "number" || !Number.isInteger(b.charges) || b.charges <= 0 || b.ledgerEntryId !== `bill_${id}`) errors.push(`Bill ${id} is not valid.`);
  }
  if (errors.length) return { ok: false, errors: errors.slice(0, 20) };
  return { ok: true, file: raw as unknown as BackupFile, warnings: warnings.slice(0, 20) };
}

/** Counts shown in the backup list and preview. */
export function backupCounts(f: Pick<BackupFile, "collections">) {
  const n = (c: string) => Object.keys(f.collections[c] ?? {}).length;
  const payments = Object.values(f.collections.ledger ?? {}).filter((e) => e.type === "payment").length;
  return {
    customers: n("customers"),
    deliveries: n("deliveries"),
    bills: n("bills"),
    payments,
    items: n("items"),
    areas: n("areas"),
    ledger: n("ledger"),
  };
}

// ---------- Retention ----------

export interface BackupGroup {
  backupId: string;
  takenAt: string;
  day: string;
  kind: BackupKind;
}
export interface RetentionPolicy {
  daily: number;
  monthly: number;
  /** Safety backups (taken just before a restore) are kept at least this many days. */
  safetyDays: number;
}
export const RETENTION: RetentionPolicy = { daily: 30, monthly: 12, safetyDays: 30 };

/**
 * Which backups to delete: keep the newest backup of each of the last `daily` days that have one, the newest backup
 * of each of the last `monthly` months, every safety backup younger than `safetyDays`, and always the newest backup.
 * Everything else (older days, extra backups on the same day) goes.
 */
export function retentionDeletes<T extends BackupGroup>(groups: readonly T[], now: Date, policy: RetentionPolicy = RETENTION): T[] {
  const valid = groups.filter((g) => Number.isFinite(Date.parse(g.takenAt)) && /^\d{4}-\d{2}-\d{2}$/.test(g.day));
  const sorted = [...valid].sort((a, b) => Date.parse(b.takenAt) - Date.parse(a.takenAt));
  const keep = new Set<string>();
  if (sorted[0]) keep.add(sorted[0].backupId);
  const days = new Map<string, T>();
  const months = new Map<string, T>();
  for (const g of sorted) {
    if (!days.has(g.day)) days.set(g.day, g);
    if (!months.has(g.day.slice(0, 7))) months.set(g.day.slice(0, 7), g);
  }
  [...days.values()].slice(0, policy.daily).forEach((g) => keep.add(g.backupId));
  [...months.values()].slice(0, policy.monthly).forEach((g) => keep.add(g.backupId));
  for (const g of sorted) {
    if (g.kind === "safety" && now.getTime() - Date.parse(g.takenAt) < policy.safetyDays * 86400_000) keep.add(g.backupId);
  }
  // Groups with an unreadable date are never deleted automatically.
  return sorted.filter((g) => !keep.has(g.backupId));
}

// ---------- Restore ----------

export interface Snapshot {
  businessId: string;
  business: Doc;
  collections: Record<string, DocMap>;
}

export type RestoreOp =
  | { type: "set"; coll: string; id: string; data: Doc; lookups: number; unit?: string }
  | { type: "update"; coll: string; id: string; data: Doc; lookups: number; unit?: string };

export interface CollectionImpact {
  name: string;
  label: string;
  mode: RestoreMode;
  /** Docs the restore creates (missing now). */
  add: number;
  /** Docs the restore changes back to the backup's version. */
  change: number;
  /** Docs identical now. */
  same: number;
  /** Docs that differ but cannot be changed (create-only records, or customers' own records). */
  kept: number;
  /** Docs that exist now but not in the backup: always kept. */
  newer: number;
}

export interface RestorePlan {
  ops: RestoreOp[];
  /** Op indexes per batched write, in order. */
  batches: number[][];
  impact: CollectionImpact[];
  /** Customers whose dues are recomputed from the ledger after the restore. */
  duesFixed: number;
  crossBusiness: boolean;
  warnings: string[];
}

export type PlanResult = { ok: true; plan: RestorePlan } | { ok: false; error: string };

export interface RestoreContext {
  targetBid: string;
  targetDemo: boolean;
  /** The restoring owner (ledger entries are created by them, as the rules require). */
  uid: string;
}

const LINK_FIELDS = ["linkedUid", "customerUid"] as const;
/** Ops per batched write, and how many rule document lookups one batch may make (Firestore allows 20). */
export const BATCH_OPS = 400;
export const BATCH_LOOKUPS = 16;

/** A business is empty when it has no customers, money or deliveries yet: only then may another business's backup go in. */
export const isEmptyBusiness = (s: Snapshot) =>
  ["customers", "ledger", "deliveries", "bills"].every((c) => Object.keys(s.collections[c] ?? {}).length === 0);

/**
 * Turns a checked backup into writes for the owner's business `ctx.targetBid`, given the business as it is now
 * (`cur`, from the safety backup). Never deletes: records added since the backup stay, money records only ever get
 * added (the ledger is create-only), and every customer's dues cache is recomputed from the ledger as it will be.
 */
export function planRestore(src: BackupFile, cur: Snapshot, ctx: RestoreContext): PlanResult {
  if (ctx.targetDemo) return { ok: false, error: "Backups cannot be restored into sample data." };
  if (src.demo || src.business?.demo === true) return { ok: false, error: "Sample data cannot be restored." };
  if (cur.businessId !== ctx.targetBid) return { ok: false, error: "The current data is of another business." };
  const cross = src.businessId !== ctx.targetBid;
  if (cross && !isEmptyBusiness(cur)) {
    return { ok: false, error: "This backup is of another business. It can only go into a new business with no customers yet, so two vendors' data never mix." };
  }
  const bid = ctx.targetBid;
  const warnings: string[] = [];
  const ops: RestoreOp[] = [];
  const impact: CollectionImpact[] = [];
  const srcCol = (n: string) => src.collections[n] ?? {};
  const curCol = (n: string) => cur.collections[n] ?? {};

  // Customers linked to the app now (customer docs are re-read whole by every backup, so this is current). Their
  // records keep or get their customerUid, so a restore never takes a linked customer's access away.
  const links = new Map<string, string>();
  if (!cross) {
    for (const [id, c] of Object.entries(curCol("customers"))) if (typeof c.linkedUid === "string" && c.linkedUid) links.set(id, c.linkedUid);
  }
  /** The doc as it should be written here: this business, and links handled. */
  const prepare = (data: Doc, now: Doc | undefined): Doc => {
    const out: Doc = { ...data, businessId: bid };
    for (const f of LINK_FIELDS) {
      if (cross) delete out[f];
      else if (now && typeof now[f] === "string" && now[f]) out[f] = now[f];
    }
    const link = typeof out.customerId === "string" ? links.get(out.customerId) : undefined;
    if (link && !("linkedUid" in out)) out.customerUid = link;
    return out;
  };

  // The ledger as it will be after the restore: today's entries plus the backup's missing ones.
  const ledgerAfter: DocMap = { ...curCol("ledger") };

  // Money first (bills with their ledger entries), so dues caches never count entries that are not written yet.
  const ledgerImpact: CollectionImpact = { name: "ledger", label: SPEC.get("ledger")!.label, mode: "createOnly", add: 0, change: 0, same: 0, kept: 0, newer: 0 };
  const billImpact: CollectionImpact = { name: "bills", label: SPEC.get("bills")!.label, mode: "createOnly", add: 0, change: 0, same: 0, kept: 0, newer: 0 };
  const sLedger = srcCol("ledger");
  const cLedger = curCol("ledger");
  const sBills = srcCol("bills");
  const cBills = curCol("bills");
  const claims = curCol("paymentClaims");
  const complaints = curCol("complaints");

  const ledgerData = (id: string, e: Doc): Doc => {
    const out = prepare(e, undefined);
    out.createdBy = ctx.uid;
    // A payment from a claim, or a complaint credit, is paired with that record by the rules. Keep the pairing only
    // when the record exists here exactly as the rules require; otherwise keep the reference under another name.
    if (typeof out.claimId === "string") {
      const c = claims[out.claimId];
      const paired = !cross && c && c.status === "confirmed" && c.customerId === out.customerId && c.confirmedPaise === -(out.amountPaise as number) && id === `pay_${out.claimId}`;
      if (!paired) {
        out.restoredClaimId = out.claimId;
        delete out.claimId;
      }
    }
    if (typeof out.complaintId === "string") {
      const c = complaints[out.complaintId];
      const paired = !cross && c && c.status === "resolved" && c.resolution === "credited" && c.customerId === out.customerId && c.creditedPaise === -(out.amountPaise as number) && id === `credit_${out.complaintId}`;
      if (!paired) {
        out.restoredComplaintId = out.complaintId;
        delete out.complaintId;
      }
    }
    return out;
  };
  const billsPlanned = new Set<string>();
  const ledgerLookups = (e: Doc) => (e.type === "bill" ? 1 : 0) + (typeof e.claimId === "string" ? 1 : 0) + (typeof e.complaintId === "string" ? 1 : 0);

  for (const [id, e] of Object.entries(sLedger)) {
    if (cLedger[id]) {
      if (same(stripVolatile(cLedger[id]!), stripVolatile(e))) ledgerImpact.same++;
      else ledgerImpact.kept++;
      continue;
    }
    if (e.type === "bill") {
      const billId = typeof e.customerId === "string" && typeof e.period === "string" ? `${e.customerId}_${e.period}` : "";
      if (id !== `bill_${billId}`) {
        warnings.push(`Ledger entry ${id} was skipped: a bill entry with an unexpected id.`);
        ledgerImpact.kept++;
        continue;
      }
      const bill = cBills[billId] ?? sBills[billId];
      if (!bill || bill.charges !== e.amountPaise) {
        warnings.push(`Ledger entry ${id} was skipped: its bill is missing or does not match.`);
        ledgerImpact.kept++;
        continue;
      }
      const unit = `bill:${billId}`;
      if (!cBills[billId]) {
        billsPlanned.add(billId);
        ops.push({ type: "set", coll: "bills", id: billId, data: prepare(sBills[billId]!, undefined), lookups: 1, unit });
        billImpact.add++;
      }
      const data = ledgerData(id, e);
      ops.push({ type: "set", coll: "ledger", id, data, lookups: ledgerLookups(data), unit });
      ledgerAfter[id] = data;
      ledgerImpact.add++;
      continue;
    }
    const data = ledgerData(id, e);
    ops.push({ type: "set", coll: "ledger", id, data, lookups: ledgerLookups(data) });
    ledgerAfter[id] = data;
    ledgerImpact.add++;
  }
  // Bills whose ledger entry already exists here (or was handled above).
  for (const [id, b] of Object.entries(sBills)) {
    if (cBills[id]) {
      if (same(stripVolatile(cBills[id]!), stripVolatile(b))) billImpact.same++;
      else billImpact.kept++;
      continue;
    }
    if (billsPlanned.has(id)) continue;
    const entry = cLedger[`bill_${id}`];
    if (!entry || entry.amountPaise !== b.charges) {
      warnings.push(`Bill ${id} was skipped: its ledger entry is missing or does not match.`);
      billImpact.kept++;
      continue;
    }
    ops.push({ type: "set", coll: "bills", id, data: prepare(b, undefined), lookups: 1 });
    billImpact.add++;
  }
  ledgerImpact.newer = Object.keys(cLedger).filter((id) => !sLedger[id]).length;
  billImpact.newer = Object.keys(cBills).filter((id) => !sBills[id]).length;

  // Dues caches from the ledger as it will be.
  const byCustomer = new Map<string, LedgerEntryLike[]>();
  for (const e of Object.values(ledgerAfter)) {
    const cid = e.customerId as string;
    const list = byCustomer.get(cid);
    if (list) list.push(e as unknown as LedgerEntryLike);
    else byCustomer.set(cid, [e as unknown as LedgerEntryLike]);
  }
  const duesOf = (cid: string): DuesCache => duesFromLedger(byCustomer.get(cid) ?? []);
  let duesFixed = 0;

  for (const spec of BACKUP_COLLECTIONS) {
    if (spec.name === "ledger" || spec.name === "bills") continue;
    const s = srcCol(spec.name);
    const c = curCol(spec.name);
    const imp: CollectionImpact = { name: spec.name, label: spec.label, mode: spec.restore, add: 0, change: 0, same: 0, kept: 0, newer: 0 };
    imp.newer = Object.keys(c).filter((id) => !s[id]).length;
    for (const [id, d] of Object.entries(s)) {
      const now = c[id];
      if (spec.restore === "no") {
        if (now && same(now, d)) imp.same++;
        else imp.kept++;
        continue;
      }
      let data = prepare(d, now);
      if (spec.name === "customers") {
        const dues = duesOf(id);
        data = { ...data, dues, ...dueFields(dues) };
        // The rules never let a customer's createdAt or source change: keep today's values on an existing customer.
        if (now) {
          for (const f of ["createdAt", "source"]) {
            if (f in now) data[f] = now[f];
            else delete data[f];
          }
        }
        if (!sameDues(dues, now?.dues as DuesCache | undefined)) duesFixed++;
      }
      if (spec.name === "deliveries" && now) {
        if (now.customerId !== d.customerId || now.date !== d.date) {
          imp.kept++;
          continue;
        }
        if ("builtAt" in now) data.builtAt = now.builtAt;
        else delete data.builtAt;
        // A day credited since the backup is frozen by the rules (status, lines, extras, creditId): keep it as it is,
        // or the whole batch would be refused and the day could be taken off the bill twice.
        if (typeof now.creditId === "string" && now.creditId) {
          if (same(now, data)) imp.same++;
          else imp.kept++;
          continue;
        }
      }
      if (now && same(now, data)) {
        imp.same++;
        continue;
      }
      if (now && spec.restore === "createOnly") {
        imp.kept++;
        continue;
      }
      ops.push({ type: "set", coll: spec.name, id, data, lookups: 0 });
      if (now) imp.change++;
      else imp.add++;
    }
    // Customers kept as they are (added since the backup) still get their dues cache checked.
    if (spec.name === "customers") {
      for (const [id, now] of Object.entries(c)) {
        if (s[id]) continue;
        const dues = duesOf(id);
        if (!sameDues(dues, now.dues as DuesCache | undefined) || now.duePaise !== dueFields(dues).duePaise) {
          ops.push({ type: "update", coll: "customers", id, data: { dues, ...dueFields(dues) }, lookups: 0 });
          duesFixed++;
        }
      }
    }
    impact.push(imp);
  }
  impact.splice(impact.findIndex((i) => i.name === "customers") + 1, 0, ledgerImpact, billImpact);

  // The business doc last: its settings as in the backup (never identity, flags or backup bookkeeping).
  const bizData: Doc = {};
  const keep = new Set<string>(BUSINESS_KEEP_FIELDS);
  for (const [k, v] of Object.entries(src.business ?? {})) {
    if (keep.has(k)) continue;
    if (!same(cur.business[k], v)) bizData[k] = v;
  }
  const srcClosed = src.business?.closedThrough;
  const curClosed = cur.business.closedThrough;
  if (typeof srcClosed === "string" && (typeof curClosed !== "string" || srcClosed > curClosed)) bizData.closedThrough = srcClosed;
  if (Object.keys(bizData).length) ops.push({ type: "update", coll: "", id: "", data: bizData, lookups: 0 });

  return { ok: true, plan: { ops, batches: batchOps(ops), impact, duesFixed, crossBusiness: cross, warnings } };
}

/** Fields that legitimately differ between two copies of the same create-only record. */
function stripVolatile(d: Doc): Doc {
  const rest = { ...d };
  for (const k of ["createdBy", "customerUid", "sentAt", "businessId"]) delete rest[k];
  return rest;
}

/**
 * Groups ops into batched writes: at most BATCH_OPS ops and BATCH_LOOKUPS rule lookups each, and ops of one unit
 * (a bill and its ledger entry, which the rules check against each other) always in the same batch.
 */
export function batchOps(ops: readonly RestoreOp[]): number[][] {
  const batches: number[][] = [];
  let cur: number[] = [];
  let lookups = 0;
  let i = 0;
  while (i < ops.length) {
    const unit = ops[i]!.unit;
    let j = i + 1;
    if (unit) while (j < ops.length && ops[j]!.unit === unit) j++;
    const idx = Array.from({ length: j - i }, (_, k) => i + k);
    const l = idx.reduce((n, k) => n + ops[k]!.lookups, 0);
    if (cur.length && (cur.length + idx.length > BATCH_OPS || lookups + l > BATCH_LOOKUPS)) {
      batches.push(cur);
      cur = [];
      lookups = 0;
    }
    cur.push(...idx);
    lookups += l;
    i = j;
  }
  if (cur.length) batches.push(cur);
  return batches;
}

/** Writes a restore may make in one day before it pauses (the free plan allows 20,000 writes a day, all vendors). */
export const RESTORE_WRITES_PER_DAY = 15_000;
