import {
  applyEntry,
  billDocId,
  billEntryId,
  chunks,
  claimPaymentEntry,
  creditEntry,
  dueFields,
  duesDelta,
  duesFromLedger,
  lastDayOf,
  ledgerEntryError,
  monthCharges,
  sameDues,
  type Complaint,
  type Customer,
  type Delivery,
  type DuesCache,
  type LedgerEntryLike,
  type LedgerType,
  type MonthCharges,
  type PaymentClaim,
} from "@doordelee/shared";
import {
  collection,
  doc,
  documentId,
  FieldPath,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from "firebase/firestore";
import { track } from "@/features/setup/data";
import { readCache } from "@/lib/cache";
import { auth, db } from "@/lib/firebase";
import { loadRates } from "./data";

/**
 * Ledger writes. Every entry is create-only with a deterministic or unique id, and every entry updates the customer's
 * dues cache (`dues`, `duePaise`, `dueSince`) in the same batch with increments, so the two never disagree and lists
 * never scan the ledger. See shared/src/ledger.ts.
 */

const col = (bid: string, name: string) => collection(db, "businesses", bid, name);
const me = () => {
  const u = auth.currentUser?.uid;
  if (!u) throw new Error("Not signed in");
  return u;
};

export type LedgerCustomer = { id: string; linkedUid?: string | null; dues?: DuesCache | null };

export type EntryDraft = {
  id: string;
  type: LedgerType;
  /** + debit (they owe more), − credit (payment, discount). */
  amountPaise: number;
  /** "before" or YYYY-MM. Payments: the month the money came in. */
  period: string;
  note?: string | null;
  method?: "cash" | "upi" | "other" | null;
  /** YYYY-MM-DD the money was received (payments). */
  paidOn?: string | null;
  refId?: string | null;
  /** Set only on a payment confirmed from a customer's claim (id pay_{claimId}; the rules pair the two). */
  claimId?: string | null;
  /** Set only on a "credit the day" entry (id credit_{complaintId}; the rules pair it with the resolved complaint). */
  complaintId?: string | null;
};

export type LedgerEntry = EntryDraft & { customerId: string; customerUid?: string; createdAt?: unknown; createdBy?: string };

/** Puts one ledger entry and the matching dues-cache increments into `batch`. Returns the cache after it. */
export function addEntry(batch: WriteBatch, bid: string, c: LedgerCustomer, e: EntryDraft): DuesCache {
  const err = ledgerEntryError(e);
  if (err) throw new Error(err);
  batch.set(doc(db, "businesses", bid, "ledger", e.id), {
    businessId: bid,
    customerId: c.id,
    ...(c.linkedUid ? { customerUid: c.linkedUid } : {}),
    type: e.type,
    amountPaise: e.amountPaise,
    period: e.period,
    note: e.note || null,
    ...(e.method ? { method: e.method } : {}),
    ...(e.paidOn ? { paidOn: e.paidOn } : {}),
    ...(e.refId ? { refId: e.refId } : {}),
    ...(e.claimId ? { claimId: e.claimId } : {}),
    ...(e.complaintId ? { complaintId: e.complaintId } : {}),
    createdBy: me(),
    createdAt: serverTimestamp(),
  });
  const next = applyEntry(c.dues, e);
  const delta = duesDelta(e)!;
  const ref = doc(db, "businesses", bid, "customers", c.id);
  const { dueSince } = dueFields(next);
  if ("credit" in delta) batch.update(ref, new FieldPath("dues", "credits"), increment(delta.credit), "duePaise", increment(-delta.credit), "dueSince", dueSince);
  else batch.update(ref, new FieldPath("dues", "debits", delta.period), increment(delta.debit), "duePaise", increment(delta.debit), "dueSince", dueSince);
  return next;
}

/** Drops every cached read that shows dues (customer lists, dashboard). */
export function dropDuesCaches(bid: string) {
  readCache.drop(`customers:${bid}`);
  readCache.drop(`dueLists:${bid}`);
  readCache.drop(`ledgerTotals:${bid}`);
}

/** A unique ledger id with a prefix (payments, adjustments): generated on the device, so offline saves work. */
const newId = (bid: string, prefix: string) => `${prefix}_${doc(col(bid, "ledger")).id}`;

/** Records money received. Works offline (not awaited); the cache and the ledger change together. */
export function recordPayment(bid: string, c: LedgerCustomer, p: { amountPaise: number; method: "cash" | "upi"; paidOn: string; note: string }): DuesCache {
  const batch = writeBatch(db);
  const next = addEntry(batch, bid, c, { id: newId(bid, "pay"), type: "payment", amountPaise: -Math.abs(p.amountPaise), period: p.paidOn.slice(0, 7), method: p.method, paidOn: p.paidOn, note: p.note });
  track(batch.commit());
  dropDuesCaches(bid);
  return next;
}

/**
 * Confirms a customer's payment claim (OC_m): the claim update, the ledger entry `pay_{claimId}` for the amount
 * actually received and the dues-cache change go in one batch, so they all land or none do. The ids are
 * deterministic and create-only, so a second device or an offline replay fails whole instead of counting twice.
 * Not awaited (works offline); a refused batch shows the save error toast and the server copy wins.
 */
export function confirmClaim(bid: string, c: LedgerCustomer, claim: Pick<PaymentClaim, "paidOn" | "utr"> & { id: string }, confirmedPaise: number): DuesCache {
  const batch = writeBatch(db);
  const e = claimPaymentEntry(claim.id, claim, confirmedPaise);
  const next = addEntry(batch, bid, c, e);
  batch.update(doc(db, "businesses", bid, "paymentClaims", claim.id), {
    status: "confirmed",
    confirmedPaise,
    ledgerEntryId: e.id,
    decidedBy: me(),
    decidedAt: serverTimestamp(),
  });
  track(batch.commit());
  dropDuesCaches(bid);
  return next;
}

/** "Not received": the claim is closed and no money moves. The customer can send it again. */
export function rejectClaim(bid: string, claimIdValue: string, reason: string) {
  track(updateDoc(doc(db, "businesses", bid, "paymentClaims", claimIdValue), {
    status: "rejected",
    rejectReason: reason.trim() || null,
    decidedBy: me(),
    decidedAt: serverTimestamp(),
  }));
}

/**
 * "Credit the day" on a Not received complaint: the complaint's resolution, the ledger adjustment `credit_{complaintId}`
 * (negative, create-only), the customer's dues-cache change and the delivery's `creditId` go in one batch. The complaint
 * id equals the delivery id ({date}_{customerId}). Check `creditProblem` first. The ids are deterministic and the
 * complaint can only move from open to resolved once, so a double tap, an offline replay or a second owner device
 * fails whole instead of crediting twice. Not awaited (works offline).
 */
export function creditComplaint(bid: string, c: LedgerCustomer, complaint: Pick<Complaint, "date" | "reason"> & { id: string }, paise: number, what: string): DuesCache {
  const batch = writeBatch(db);
  const e = creditEntry(complaint, complaint.id, paise, what);
  const next = addEntry(batch, bid, c, e);
  batch.update(doc(db, "businesses", bid, "complaints", complaint.id), {
    status: "resolved",
    resolution: "credited",
    creditedPaise: paise,
    ledgerEntryId: e.id,
    decidedBy: me(),
    decidedAt: serverTimestamp(),
  });
  // Freezes the day (status, lines, extras) so marking it not delivered later cannot credit it twice (LATER 36c).
  // The rules require this stamp, and that the day was marked delivered, in the same batch. editedAt lets backups see it.
  batch.update(doc(db, "businesses", bid, "deliveries", complaint.id), { creditId: complaint.id, editedAt: Timestamp.now() });
  track(batch.commit());
  dropDuesCaches(bid);
  return next;
}

/** Closes a complaint without money (the owner called the customer, or it was a mistake). */
export function dismissComplaint(bid: string, complaintIdValue: string) {
  track(updateDoc(doc(db, "businesses", bid, "complaints", complaintIdValue), { status: "resolved", resolution: "dismissed", decidedBy: me(), decidedAt: serverTimestamp() }));
}

/** A correction: positive = extra charge for a month, negative = discount or write-off. */
export function addAdjustment(bid: string, c: LedgerCustomer, amountPaise: number, period: string, note: string): DuesCache {
  const batch = writeBatch(db);
  const next = addEntry(batch, bid, c, { id: newId(bid, "adj"), type: "adjustment", amountPaise, period, note });
  track(batch.commit());
  dropDuesCaches(bid);
  return next;
}

/** One customer's ledger. `complete` is true only when it came from the server whole (not the offline cache, not cut off). */
export async function loadLedger(bid: string, customerId: string): Promise<{ entries: LedgerEntry[]; complete: boolean }> {
  const snap = await getDocs(query(col(bid, "ledger"), where("customerId", "==", customerId), limit(1000)));
  return { entries: snap.docs.map((d) => ({ ...(d.data() as LedgerEntry), id: d.id })), complete: !snap.metadata.fromCache && snap.size < 1000 };
}

/**
 * The customer screen reads the ledger anyway: if the cache on the customer doc does not match it (an old app
 * version, or a write from before the cache existed), rewrite the cache from the ledger. One write, only on mismatch.
 */
export function repairDuesIfNeeded(bid: string, customerId: string, cached: DuesCache | null | undefined, ledger: { entries: LedgerEntryLike[]; complete: boolean }): DuesCache {
  const truth = duesFromLedger(ledger.entries);
  // Never "repair" from an offline or cut-off ledger: that could replace a right cache with a wrong one.
  if (!ledger.complete) return cached ?? truth;
  if (!sameDues(truth, cached)) {
    track(updateDoc(doc(db, "businesses", bid, "customers", customerId), { dues: truth, ...dueFields(truth) }));
    dropDuesCaches(bid);
  }
  return truth;
}

/**
 * One-time fill of the dues cache for a business whose ledger was written before the cache existed (Phase 1 opening
 * dues). Reads the ledger once, page by page, then sets `duesCacheV: 1` on the business so it never runs again.
 */
export async function ensureDuesCache(bid: string): Promise<void> {
  const entries = new Map<string, LedgerEntryLike[]>();
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    const base = query(col(bid, "ledger"), orderBy(documentId()), limit(1000));
    const snap = await getDocsFromServer(last ? query(base, startAfter(last)) : base);
    for (const d of snap.docs) {
      const cid = d.get("customerId") as string;
      entries.set(cid, [...(entries.get(cid) ?? []), d.data() as LedgerEntryLike]);
    }
    if (snap.size < 1000) break;
    last = snap.docs.at(-1);
  }
  for (const group of chunks([...entries.keys()], 400)) {
    const batch = writeBatch(db);
    for (const cid of group) {
      const d = duesFromLedger(entries.get(cid)!);
      batch.update(doc(db, "businesses", bid, "customers", cid), { dues: d, ...dueFields(d) });
    }
    await batch.commit();
  }
  await updateDoc(doc(db, "businesses", bid), { duesCacheV: 1 });
  dropDuesCaches(bid);
}

export class UnpricedError extends Error {
  constructor(public count: number) {
    super(`${count} delivered items have no rate`);
  }
}

export type CloseResult = { billed: number; alreadyClosed: number; deliveries: number; unpriced: number };

/**
 * Month close (no Cloud Functions on the free plan, so the owner's device does it): every customer's charges for the
 * month become one stored bill doc plus one `bill_{cid}_{month}` ledger entry, and their dues cache moves with it.
 * Afterwards bills for that month are read from the bill doc (1 read), never rebuilt from deliveries.
 *
 * - Reads come from the server only (`getDocsFromServer`): a partial offline cache must never become a bill.
 * - Cost: one read per delivery doc of the month (once), one per billed customer, plus the month's existing bills.
 * - Safe to retry: customers already billed are skipped, and the rules make bill ids create-only.
 * - Stops with `UnpricedError` if a delivered item had no rate, unless `allowUnpriced` (then it is left out).
 */
export async function closeMonth(bid: string, month: string, opts: { allowUnpriced?: boolean; onProgress?: (done: number, total: number) => void } = {}): Promise<CloseResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
  const from = `${month}-01`;
  const to = lastDayOf(month);
  const existing = await getDocsFromServer(query(col(bid, "bills"), where("month", "==", month)));
  const done = new Set(existing.docs.map((d) => d.get("customerId") as string));

  const byCustomer = new Map<string, Delivery[]>();
  let count = 0;
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    const base = query(col(bid, "deliveries"), where("date", ">=", from), where("date", "<=", to), orderBy("date"), limit(1000));
    const snap = await getDocsFromServer(last ? query(base, startAfter(last)) : base);
    for (const d of snap.docs) {
      const x = d.data() as Delivery;
      count++;
      if (done.has(x.customerId)) continue;
      byCustomer.set(x.customerId, [...(byCustomer.get(x.customerId) ?? []), x]);
    }
    if (snap.size < 1000) break;
    last = snap.docs.at(-1);
  }

  readCache.drop(`rates:${bid}`);
  const rates = await loadRates(bid);
  const charges = new Map<string, MonthCharges>();
  let unpriced = 0;
  for (const [cid, ds] of byCustomer) {
    const c = monthCharges(month, ds, rates);
    unpriced += c.unpriced;
    if (c.charges > 0) charges.set(cid, c);
  }
  if (unpriced > 0 && !opts.allowUnpriced) throw new UnpricedError(unpriced);

  // The customers being billed (their dues cache and link), by id, 30 at a time.
  const customers = new Map<string, Customer>();
  for (const ids of chunks([...charges.keys()])) {
    const snap = await getDocsFromServer(query(col(bid, "customers"), where(documentId(), "in", ids)));
    for (const d of snap.docs) customers.set(d.id, d.data() as Customer);
  }

  const ids = [...charges.keys()].filter((id) => customers.has(id));
  let written = 0;
  opts.onProgress?.(0, ids.length);
  // 8 customers a batch: the rules check each bill against its ledger entry (2 document lookups per customer), and
  // a batched write may make at most 20 such lookups in total.
  for (const group of chunks(ids, 8)) {
    const batch = writeBatch(db);
    for (const cid of group) {
      const c = charges.get(cid)!;
      const cust = customers.get(cid)!;
      const billId = billDocId(cid, month);
      batch.set(doc(db, "businesses", bid, "bills", billId), {
        businessId: bid,
        customerId: cid,
        ...(cust.linkedUid ? { customerUid: cust.linkedUid } : {}),
        ...c,
        ledgerEntryId: billEntryId(cid, month),
        createdBy: me(),
        createdAt: serverTimestamp(),
      });
      addEntry(batch, bid, { id: cid, linkedUid: cust.linkedUid, dues: cust.dues }, { id: billEntryId(cid, month), type: "bill", amountPaise: c.charges, period: month, refId: billId });
    }
    await batch.commit();
    written += group.length;
    opts.onProgress?.(written, ids.length);
  }
  await updateDoc(doc(db, "businesses", bid), { closedThrough: month });
  dropDuesCaches(bid);
  return { billed: written, alreadyClosed: done.size, deliveries: count, unpriced };
}
