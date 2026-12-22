import {
  BACKUP_COLLECTIONS,
  BACKUP_FORMAT,
  BACKUP_SPEC_VERSION,
  BACKUP_VERSION,
  canBuildOn,
  dayKey,
  encodeDoc,
  mergeSince,
  mergeWindow,
  sinceStart,
  today as todayKey,
  windowStart,
  type BackupFile,
  type BackupKind,
  type DocMap,
} from "@doordelee/shared";
import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDocFromServer,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type Query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import i18n from "i18next";

/**
 * Reads one business for a backup, always from the server (a partial offline cache must never become a backup),
 * 500 docs a page. With a usable previous backup it reads only what can have changed (see BACKUP_COLLECTIONS);
 * without one it reads everything once.
 */
const PAGE = 500;

async function readPaged(base: Query, order: QueryConstraint): Promise<{ docs: DocMap; reads: number }> {
  const docs: DocMap = {};
  let reads = 0;
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    const q = last ? query(base, order, startAfter(last), limit(PAGE)) : query(base, order, limit(PAGE));
    const snap = await getDocsFromServer(q);
    reads += Math.max(1, snap.size); // an empty result still costs one read
    for (const d of snap.docs) docs[d.id] = encodeDoc(d.data());
    if (snap.size < PAGE) break;
    last = snap.docs.at(-1);
  }
  return { docs, reads };
}

export interface SnapshotProgress {
  collection: string;
  reads: number;
}

export async function takeSnapshot(
  bid: string,
  opts: { kind: BackupKind; prev: BackupFile | null; onProgress?: (p: SnapshotProgress) => void },
): Promise<BackupFile> {
  if (!navigator.onLine) throw new Error("offline");
  const now = new Date();
  const bizSnap = await getDocFromServer(doc(db, "businesses", bid));
  if (!bizSnap.exists()) throw new Error(i18n.t("backup:err.noBusiness"));
  const business = encodeDoc(bizSnap.data());
  if (business.demo === true) throw new Error(i18n.t("backup:err.sample"));
  const tz = typeof business.tz === "string" ? business.tz : undefined;
  const today = todayKey(tz, now);
  const prev = opts.prev && canBuildOn(opts.prev, bid, now).ok ? opts.prev : null;
  let reads = 1;
  const collections: Record<string, DocMap> = {};

  for (const spec of BACKUP_COLLECTIONS) {
    const col = collection(db, "businesses", bid, spec.name);
    const old = prev?.collections[spec.name] ?? {};
    let docs: DocMap;
    if (!prev || spec.refresh.kind === "full") {
      const r = await readPaged(col, orderBy(documentId()));
      docs = r.docs;
      reads += r.reads;
    } else if (spec.refresh.kind === "window") {
      const from = windowStart(today, spec.refresh.days);
      const r = await readPaged(query(col, where(spec.refresh.field, ">=", from)), orderBy(spec.refresh.field));
      docs = mergeWindow(old, r.docs, spec.refresh.field, from);
      reads += r.reads;
    } else {
      let fresh: DocMap = {};
      for (const field of spec.refresh.fields) {
        const since = Timestamp.fromDate(sinceStart(prev.takenAt, spec.refresh.margins?.[field]));
        const r = await readPaged(query(col, where(field, ">=", since)), orderBy(field));
        fresh = { ...fresh, ...r.docs };
        reads += r.reads;
      }
      docs = mergeSince(old, fresh);
    }
    collections[spec.name] = docs;
    opts.onProgress?.({ collection: spec.label, reads });
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    specVersion: BACKUP_SPEC_VERSION,
    backupId: `${dayKey(now, tz)}_${now.getTime().toString(36)}`,
    businessId: bid,
    businessName: typeof business.name === "string" ? business.name : "",
    demo: false,
    kind: opts.kind,
    takenAt: now.toISOString(),
    day: dayKey(now, tz),
    reads,
    incremental: !!prev,
    business,
    collections,
  };
}

/** Reads a full backup would cost, from count queries (about 1 read per 1,000 docs, so ~20 reads). */
export async function estimateFullReads(bid: string): Promise<number> {
  const counts = await Promise.all(
    BACKUP_COLLECTIONS.map((s) => getCountFromServer(collection(db, "businesses", bid, s.name)).then((c) => Math.max(1, c.data().count))),
  );
  return 1 + counts.reduce((a, b) => a + b, 0);
}

/** Counts for the restore preview: what is there now, and what was added since `since`. */
export async function currentCounts(bid: string, since: Date) {
  const col = (n: string) => collection(db, "businesses", bid, n);
  const at = Timestamp.fromDate(since);
  const n = (q: Query) => getCountFromServer(q).then((c) => c.data().count);
  const [customers, deliveries, bills, payments, items, areas, ledger, moneySince, markedSince] = await Promise.all([
    n(col("customers")),
    n(col("deliveries")),
    n(col("bills")),
    n(query(col("ledger"), where("type", "==", "payment"))),
    n(col("items")),
    n(col("areas")),
    n(col("ledger")),
    n(query(col("ledger"), where("createdAt", ">", at))),
    n(query(col("deliveries"), where("markedAt", ">", at))),
  ]);
  return { customers, deliveries, bills, payments, items, areas, ledger, moneySince, markedSince };
}
