import {
  chunks,
  decodeValue,
  planRestore,
  RESTORE_WRITES_PER_DAY,
  today as todayKey,
  type BackupFile,
  type RestoreOp,
  type RestorePlan,
} from "@doordelee/shared";
import { collection, doc, documentId, getDocsFromServer, query, serverTimestamp, Timestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { dropDuesCaches } from "@/features/billing/ledger";
import { readCache } from "@/lib/cache";
import { auth, db } from "@/lib/firebase";
import { DriveError, driveToken } from "./drive";
import { backupBaseName, JSON_MIME, saveToDevice } from "./files";
import { idbDel, idbGet, idbSet } from "./idb";
import { runBackup, type BackupState, type BackupStep } from "./run";
import { takeSnapshot } from "./snapshot";

/**
 * Restore (no Cloud Functions): a safety backup of the business as it is now comes first, then the backup is turned
 * into batched writes the rules accept (shared `planRestore`) and written batch by batch. Progress is kept in
 * IndexedDB after every batch, so a failure, a closed tab or the free plan's daily write limit only pauses it:
 * "Resume" carries on from the next batch.
 */

export interface RestoreJob {
  bid: string;
  source: { backupId: string; takenAt: string; businessName: string };
  safety: { backupId: string; where: "drive" | "device" };
  total: number;
  next: number;
  writes: number;
  /** Writes made on `day` (IST), for the daily cap. */
  day: string;
  writesToday: number;
  startedAt: string;
  impact: RestorePlan["impact"];
  duesFixed: number;
  warnings: string[];
}
type Stored = { ops: RestoreOp[]; batches: number[][] };

const jobKey = (bid: string) => `restore:${bid}`;
const opsKey = (bid: string) => `restore-ops:${bid}`;

export const loadRestoreJob = (bid: string) => idbGet<RestoreJob>(jobKey(bid));

export class RestorePaused extends Error {
  constructor(public job: RestoreJob) {
    super("paused");
  }
}

export type RestoreStep = { step: "safety"; backup?: BackupStep } | { step: "plan" } | { step: "write"; done: number; total: number } | { step: "done" };

/**
 * Starts a restore of `src` into the owner's business. Must be called from a tap (the safety backup may need the
 * Google popup). Throws with a readable message when the backup cannot go into this business.
 */
export async function startRestore(s: BackupState, src: BackupFile, onStep: (st: RestoreStep) => void): Promise<RestoreJob> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Sign in again, then try again.");
  if (s.demo) throw new Error("Backups cannot be restored into sample data.");
  if (!navigator.onLine) throw new Error("offline");
  // Drive access first, straight from the tap (a popup after other awaits is blocked). Without Drive, the safety
  // copy is saved on this device instead.
  let where: "drive" | "device" = "drive";
  try {
    await driveToken(true);
  } catch (e) {
    if (!(e instanceof DriveError) || e.code === "offline") throw e;
    where = "device";
  }
  if (await loadRestoreJob(s.bid)) throw new Error("A restore is already paused. Resume it first.");

  // 1. Safety backup of the business as it is now. It is also the "now" the restore is planned against.
  onStep({ step: "safety" });
  let current: BackupFile | null = null;
  if (where === "drive") {
    try {
      current = (await runBackup(s, { kind: "safety", interactive: false, confirmFull: async () => true, onStep: (b) => onStep({ step: "safety", backup: b }) })).file;
    } catch (e) {
      if (!(e instanceof DriveError) || e.code === "offline") throw e;
      where = "device";
    }
  }
  if (!current) {
    current = await takeSnapshot(s.bid, { kind: "safety", prev: null });
    saveToDevice(new Blob([JSON.stringify(current)], { type: JSON_MIME }), `${backupBaseName(current)}.json`);
  }

  onStep({ step: "plan" });
  const r = planRestore(src, { businessId: s.bid, business: current.business, collections: current.collections }, { targetBid: s.bid, targetDemo: s.demo, uid });
  if (!r.ok) throw new Error(r.error);
  const job: RestoreJob = {
    bid: s.bid,
    source: { backupId: src.backupId, takenAt: src.takenAt, businessName: src.businessName },
    safety: { backupId: current.backupId, where },
    total: r.plan.batches.length,
    next: 0,
    writes: 0,
    day: todayKey(),
    writesToday: 0,
    startedAt: new Date().toISOString(),
    impact: r.plan.impact,
    duesFixed: r.plan.duesFixed,
    warnings: r.plan.warnings,
  };
  await idbSet(opsKey(s.bid), { ops: r.plan.ops, batches: r.plan.batches } satisfies Stored);
  await idbSet(jobKey(s.bid), job);
  return continueRestore(s.bid, onStep, false);
}

const ts = (sec: number, ns: number) => new Timestamp(sec, ns);
const refOf = (bid: string, op: RestoreOp) => (op.coll ? doc(db, "businesses", bid, op.coll, op.id) : doc(db, "businesses", bid));

/** Create-only docs of a batch that are already there: the batch was written before the app stopped. */
async function alreadyWritten(bid: string, ops: RestoreOp[]): Promise<boolean> {
  const createOnly = ops.filter((o) => ["ledger", "bills", "rates"].includes(o.coll));
  if (!createOnly.length) return false;
  for (const coll of new Set(createOnly.map((o) => o.coll))) {
    const ids = createOnly.filter((o) => o.coll === coll).map((o) => o.id);
    for (const g of chunks(ids)) {
      const snap = await getDocsFromServer(query(collection(db, "businesses", bid, coll), where(documentId(), "in", g)));
      if (snap.size !== g.length) return false;
    }
  }
  return true;
}

/** Writes the remaining batches. `resumed`: the first batch may already be written (checked on refusal). */
export async function continueRestore(bid: string, onStep: (st: RestoreStep) => void, resumed = true): Promise<RestoreJob> {
  const job = await loadRestoreJob(bid);
  const stored = await idbGet<Stored>(opsKey(bid));
  if (!job || !stored) throw new Error("There is no restore to resume.");
  if (!navigator.onLine) throw new Error("offline");
  const day = todayKey();
  if (job.day !== day) {
    job.day = day;
    job.writesToday = 0;
  }
  let first = resumed;
  for (let b = job.next; b < stored.batches.length; b++) {
    const idx = stored.batches[b]!;
    if (job.writesToday + idx.length > RESTORE_WRITES_PER_DAY) {
      await idbSet(jobKey(bid), job);
      throw new RestorePaused(job);
    }
    onStep({ step: "write", done: b, total: stored.batches.length });
    const ops = idx.map((i) => stored.ops[i]!);
    const batch = writeBatch(db);
    for (const op of ops) {
      const data = decodeValue(op.data, ts) as Record<string, unknown>;
      if (op.type === "set") batch.set(refOf(bid, op), data);
      else batch.update(refOf(bid, op), data);
    }
    try {
      await batch.commit();
    } catch (e) {
      const denied = (e as { code?: string }).code === "permission-denied";
      if (!(first && denied && (await alreadyWritten(bid, ops)))) {
        await idbSet(jobKey(bid), job);
        throw e;
      }
    }
    first = false;
    job.next = b + 1;
    job.writes += ops.length;
    job.writesToday += ops.length;
    await idbSet(jobKey(bid), job);
  }
  await updateDoc(doc(db, "businesses", bid), { lastRestoreAt: serverTimestamp() }).catch(() => undefined);
  await idbDel(opsKey(bid));
  await idbDel(jobKey(bid));
  dropDuesCaches(bid);
  for (const k of ["rates", "members", "offerMembers"]) readCache.drop(`${k}:${bid}`);
  onStep({ step: "done" });
  return job;
}

/** Drops a paused restore (the data already written stays; the safety backup can undo it). */
export async function abandonRestore(bid: string) {
  await idbDel(opsKey(bid));
  await idbDel(jobKey(bid));
}
