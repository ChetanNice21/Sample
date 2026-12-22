import { backupCounts, retentionDeletes, type BackupFile, type BackupKind } from "@doordelee/shared";
import { doc, Timestamp, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { downloadFile, driveToken, ensureFolder, listBackupFiles, trashFile, uploadFile, type DriveFile } from "./drive";
import { backupBaseName, buildWorkbook, gzip, JSON_MIME, parseBackupBytes, saveToDevice } from "./files";
import { idbGet, idbSet } from "./idb";
import { estimateFullReads, takeSnapshot, type SnapshotProgress } from "./snapshot";
import i18n from "i18next";

/**
 * "Back up now", "Back up on open" and the safety backup before a restore: read the business (only what changed since
 * the last backup when that backup is at hand), write the JSON (gzip) and Excel files to the owner's Google Drive
 * folder "DoorDelee backups", note the backup on the business doc (1 write), then delete old backups beyond
 * 30 daily and 12 monthly. No Cloud Functions, no Storage.
 */

export interface BackupState {
  bid: string;
  demo: boolean;
  lastBackupId: string | null;
  lastBackupFileId: string | null;
}

export interface BackupResult {
  file: BackupFile;
  fileId: string | null;
  deleted: number;
}

/** A full backup above this many reads is never started without the owner saying yes. */
export const AUTO_FULL_LIMIT = 5_000;

export class BackupCancelled extends Error {
  constructor() {
    super("cancelled");
  }
}

const cacheKey = (bid: string) => `last:${bid}`;
type Cached = { backupId: string; gz: Blob };

let running: Promise<BackupResult> | null = null;
export const backupRunning = () => running !== null;

/** The previous backup to build on: this device's copy, else the Drive file (no Firestore reads either way). */
async function previous(s: BackupState, token: string | null): Promise<BackupFile | null> {
  if (!s.lastBackupId) return null;
  try {
    const c = await idbGet<Cached>(cacheKey(s.bid));
    if (c?.backupId === s.lastBackupId) return (await parseBackupBytes(await c.gz.arrayBuffer())).file;
  } catch {
    /* fall through to Drive */
  }
  if (!token || !s.lastBackupFileId) return null;
  try {
    const f = (await parseBackupBytes(await downloadFile(token, s.lastBackupFileId))).file;
    return f.backupId === s.lastBackupId ? f : null;
  } catch {
    return null;
  }
}

export type BackupStep = { step: "drive" | "reading" | "files" | "upload" | "tidy"; detail?: SnapshotProgress };

export interface BackupOptions {
  kind: BackupKind;
  /** From a tap: may open the Google popup. Must be called before any other await in the tap handler. */
  interactive: boolean;
  /** "drive" (default) or "device" (download the two files instead; nothing is recorded). */
  target?: "drive" | "device";
  /** Device downloads: which files. */
  files?: ("json" | "xlsx")[];
  /** Asked before a full backup (no previous backup at hand); return false to stop. */
  confirmFull?: (reads: number) => Promise<boolean>;
  onStep?: (s: BackupStep) => void;
}

export function runBackup(s: BackupState, opts: BackupOptions): Promise<BackupResult> {
  if (running) return running;
  running = doBackup(s, opts).finally(() => {
    running = null;
  });
  return running;
}

async function doBackup(s: BackupState, opts: BackupOptions): Promise<BackupResult> {
  if (s.demo) throw new Error(i18n.t("backup:err.sample"));
  const toDrive = (opts.target ?? "drive") === "drive";
  opts.onStep?.({ step: "drive" });
  // The token first: a popup opened after other awaits is blocked by the browser.
  const token = toDrive ? await driveToken(opts.interactive) : await driveToken(false).catch(() => null);
  if (!navigator.onLine) throw new Error("offline");

  const prev = await previous(s, token);
  if (!prev) {
    const reads = await estimateFullReads(s.bid);
    const ok = opts.confirmFull ? await opts.confirmFull(reads) : reads <= AUTO_FULL_LIMIT;
    if (!ok) throw new BackupCancelled();
  }
  opts.onStep?.({ step: "reading" });
  const file = await takeSnapshot(s.bid, { kind: opts.kind, prev, onProgress: (p) => opts.onStep?.({ step: "reading", detail: p }) });

  opts.onStep?.({ step: "files" });
  const json = JSON.stringify(file);
  const base = backupBaseName(file);
  const wanted = opts.files ?? ["json", "xlsx"];

  if (!toDrive) {
    if (wanted.includes("json")) saveToDevice(new Blob([json], { type: JSON_MIME }), `${base}.json`);
    if (wanted.includes("xlsx")) saveToDevice(await buildWorkbook(file), `${base}.xlsx`);
    return { file, fileId: null, deleted: 0 };
  }

  const gz = await gzip(json);
  const xlsx = await buildWorkbook(file);
  opts.onStep?.({ step: "upload" });
  const folder = await ensureFolder(token!);
  const c = backupCounts(file);
  const props = {
    dd: "1",
    bid: s.bid,
    bk: file.backupId,
    kind: file.kind,
    at: file.takenAt,
    day: file.day,
    n: `${c.customers}/${c.deliveries}/${c.bills}`,
  };
  const jsonFile = await uploadFile(token!, folder, `${base}.json.gz`, gz, { ...props, fmt: "json" });
  // The Excel copy is for people; the backup counts once the JSON is safe.
  await uploadFile(token!, folder, `${base}.xlsx`, xlsx, { ...props, fmt: "xlsx" }).catch((e) => console.error("excel upload", e));

  await updateDoc(doc(db, "businesses", s.bid), {
    lastBackupAt: Timestamp.fromDate(new Date(file.takenAt)),
    lastBackupId: file.backupId,
    lastBackupFileId: jsonFile.id,
    lastBackupReads: file.reads,
    lastBackupKind: file.kind,
  });
  await idbSet(cacheKey(s.bid), { backupId: file.backupId, gz } satisfies Cached).catch(() => undefined);

  opts.onStep?.({ step: "tidy" });
  const deleted = await prune(token!, s.bid).catch((e) => {
    console.error("backup retention", e);
    return 0;
  });
  return { file, fileId: jsonFile.id, deleted };
}

export interface BackupListItem {
  backupId: string;
  takenAt: string;
  day: string;
  kind: BackupKind;
  counts: { customers: number; deliveries: number; bills: number } | null;
  json: DriveFile | null;
  xlsx: DriveFile | null;
}

/** Backups on Drive grouped by backup (JSON + Excel), newest first. */
export function groupFiles(files: DriveFile[]): BackupListItem[] {
  const by = new Map<string, BackupListItem>();
  for (const f of files) {
    const p = f.appProperties ?? {};
    if (!p.bk) continue;
    const g = by.get(p.bk) ?? {
      backupId: p.bk,
      takenAt: p.at ?? f.createdTime,
      day: p.day ?? (p.at ?? f.createdTime).slice(0, 10),
      kind: (["manual", "auto", "safety"].includes(p.kind ?? "") ? p.kind : "manual") as BackupKind,
      counts: null,
      json: null,
      xlsx: null,
    };
    const n = (p.n ?? "").split("/").map(Number);
    if (n.length === 3 && n.every(Number.isFinite)) g.counts = { customers: n[0]!, deliveries: n[1]!, bills: n[2]! };
    if (p.fmt === "json") g.json = f;
    if (p.fmt === "xlsx") g.xlsx = f;
    by.set(p.bk, g);
  }
  return [...by.values()].sort((a, b) => Date.parse(b.takenAt) - Date.parse(a.takenAt));
}

export async function listBackups(token: string, bid: string): Promise<BackupListItem[]> {
  return groupFiles(await listBackupFiles(token, bid));
}

/** Keeps the last 30 daily and 12 monthly backups (and recent safety backups); bins the rest. */
async function prune(token: string, bid: string): Promise<number> {
  const groups = await listBackups(token, bid);
  const gone = retentionDeletes(groups, new Date());
  let n = 0;
  for (const g of gone) {
    for (const f of [g.json, g.xlsx]) {
      if (!f) continue;
      await trashFile(token, f.id);
      n++;
    }
  }
  return n;
}

/** Downloads one Drive backup and checks it. */
export async function fetchBackup(token: string, fileId: string) {
  return parseBackupBytes(await downloadFile(token, fileId));
}
