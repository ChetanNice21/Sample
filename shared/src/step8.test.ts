import { describe, expect, it } from "vitest";
import {
  BACKUP_COLLECTIONS,
  BACKUP_FORMAT,
  BACKUP_SPEC_VERSION,
  BACKUP_VERSION,
  breaksCreditLock,
  creditEntry,
  creditProblem,
  deliveryAmount,
  duesFromLedger,
  dueFields,
  isCreditLocked,
  monthCharges,
  offerQueryBound,
  OFFER_QUERY_LAGS_MS,
  planRestore,
  sinceStart,
  SINCE_MARGIN_DAYS,
  withDues,
  type BackupFile,
  type Delivery,
  type LedgerEntryLike,
  type RateLike,
  type Snapshot,
} from "./index";

// Phase 2 Step 8 review fixes: "credit the day" can no longer double-credit (LATER 36c), restore keeps credited days,
// the offers query retries further back when the device clock runs ahead (LATER 37j), and backups read less.

const rates: RateLike[] = [{ itemId: "milk", packSizeId: "1l", effectiveFrom: "2026-01-01", amount: 6000 }];
const line = { itemId: "milk", itemName: "Milk", unit: "L", packSizeId: "1l", packLabel: "1 L", packs: 1, qty: 1, delivered: null };
const day = (date: string, status: Delivery["status"], extra: Partial<Delivery> = {}): Delivery => ({
  businessId: "b1", date, customerId: "c1", areaId: "a1", wingId: null, routeOrder: 1, customerName: "Patil", spot: "A-1",
  lines: [line], extras: [], status, reason: null, note: null, markedBy: "u", markedAt: null, ...extra,
});

describe("credit the day never counts twice (LATER 36c)", () => {
  const delivered = day("2026-12-09", "delivered");
  const worth = deliveryAmount(delivered, rates).paise;

  it("allows a credit only for a billed (delivered) day, up to what it was billed", () => {
    expect(worth).toBe(6000);
    expect(creditProblem(delivered, worth, 6000)).toBeNull();
    expect(creditProblem(delivered, worth, 3000)).toBeNull(); // less quantity
    expect(creditProblem(delivered, worth, 6001)).toMatch(/At most ₹60/);
    expect(creditProblem(delivered, worth, 0)).toMatch(/amount/);
    expect(creditProblem(null, 0, 6000)).toMatch(/no delivery record/);
  });

  it("refuses a day that is not billed: not delivered, skipped or still pending", () => {
    for (const s of ["notDelivered", "skipped", "pending"] as const) expect(creditProblem(day("2026-12-09", s), 0, 6000)).toMatch(/not billed/);
  });

  it("refuses a second credit, and an unpriced delivered day has no cap", () => {
    expect(creditProblem({ ...delivered, creditId: "2026-12-09_c1" }, worth, 100)).toMatch(/already credited/);
    expect(creditProblem(delivered, 0, 9999)).toBeNull();
  });

  it("freezes a credited day: status, lines and extras cannot change; other fields can", () => {
    const credited = { ...delivered, creditId: "2026-12-09_c1" } as unknown as Record<string, unknown>;
    expect(isCreditLocked(credited as { creditId?: string })).toBe(true);
    expect(isCreditLocked(delivered)).toBe(false);
    expect(breaksCreditLock(credited, { ...credited, status: "notDelivered" })).toBe(true);
    expect(breaksCreditLock(credited, { ...credited, lines: [{ ...line, delivered: 0.5 }] })).toBe(true);
    expect(breaksCreditLock(credited, { ...credited, extras: [{ ...line }] })).toBe(true);
    expect(breaksCreditLock(credited, { ...credited, creditId: null })).toBe(true);
    expect(breaksCreditLock(credited, { ...credited, note: "rang twice" })).toBe(false);
    expect(breaksCreditLock(delivered as unknown as Record<string, unknown>, { ...delivered, status: "notDelivered" })).toBe(false);
  });

  it("the month nets the day once: charged as delivered, credited once (the old bug charged 0 and credited too)", () => {
    const month = [day("2026-12-08", "delivered"), delivered, day("2026-12-10", "delivered")];
    const credit = creditEntry({ date: "2026-12-09", reason: "Not delivered" }, "2026-12-09_c1", worth, "Milk 1 L");
    const charges = monthCharges("2026-12", month, rates);
    const ledger: LedgerEntryLike[] = [{ type: "bill", amountPaise: charges.charges, period: "2026-12" }, credit];
    expect(charges.charges).toBe(18000);
    expect(dueFields(duesFromLedger(ledger)).duePaise).toBe(12000); // two days paid for, not one
    // The bill screen of the open month shows the same total from the cache.
    expect(withDues(charges, [credit]).total).toBe(12000);
    // Had the day also been marked not delivered, the customer would owe 6000 for two delivered days: the lock forbids it.
    const doubled = monthCharges("2026-12", [month[0]!, day("2026-12-09", "notDelivered"), month[2]!], rates);
    expect(withDues(doubled, [credit]).total).toBe(6000);
  });
});

describe("restore keeps a day credited since the backup", () => {
  const file = (collections: BackupFile["collections"]): BackupFile => ({
    format: BACKUP_FORMAT, version: BACKUP_VERSION, specVersion: BACKUP_SPEC_VERSION, backupId: "x", businessId: "biz", businessName: "S",
    demo: false, kind: "manual", takenAt: "2026-12-18T17:30:00.000Z", day: "2026-12-18", reads: 1, incremental: false, business: {}, collections,
  });
  const snap = (collections: Snapshot["collections"]): Snapshot => ({ businessId: "biz", business: {}, collections });
  const ctx = { targetBid: "biz", targetDemo: false, uid: "owner" };
  const d = { businessId: "biz", date: "2026-12-09", customerId: "c1", status: "delivered", builtAt: { $ts: [5, 0] } };

  it("never rewrites a credited delivery (the rules would refuse the whole batch)", () => {
    const r = planRestore(file({ deliveries: { "2026-12-09_c1": { ...d, status: "notDelivered" } } }), snap({ deliveries: { "2026-12-09_c1": { ...d, creditId: "2026-12-09_c1" } } }), ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops.filter((o) => o.coll === "deliveries")).toEqual([]);
    expect(r.plan.impact.find((i) => i.name === "deliveries")).toMatchObject({ kept: 1, change: 0 });
  });

  it("still restores an uncredited delivery, and a credited one from the backup when it is missing now", () => {
    const r = planRestore(file({ deliveries: { "2026-12-09_c1": { ...d, creditId: "2026-12-09_c1" }, "2026-12-10_c1": { ...d, date: "2026-12-10" } } }), snap({ deliveries: { "2026-12-10_c1": { ...d, date: "2026-12-10", status: "pending" } } }), ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops.filter((o) => o.coll === "deliveries").map((o) => o.id).sort()).toEqual(["2026-12-09_c1", "2026-12-10_c1"]);
  });
});

describe("offers query bound (LATER 37j)", () => {
  it("starts a minute back and steps further back on each refusal, then gives up", () => {
    const now = Date.parse("2026-12-21T10:00:00Z");
    expect(offerQueryBound(now, 0)).toBe(now - 60_000);
    const bounds = OFFER_QUERY_LAGS_MS.map((_, i) => offerQueryBound(now, i)!);
    expect([...bounds].sort((a, b) => b - a)).toEqual(bounds); // strictly older each time
    expect(offerQueryBound(now, OFFER_QUERY_LAGS_MS.length)).toBeNull();
  });
});

describe("backup read margins (free plan)", () => {
  it("deliveries re-read builtAt with a 1-day margin, marks and edits with the full margin", () => {
    const spec = BACKUP_COLLECTIONS.find((s) => s.name === "deliveries")!.refresh;
    if (spec.kind !== "since") throw new Error("deliveries must be a since refresh");
    expect(spec.fields).toEqual(["builtAt", "markedAt", "editedAt"]);
    const prev = "2026-12-20T03:00:00.000Z";
    expect(sinceStart(prev, spec.margins?.builtAt).toISOString()).toBe("2026-12-19T03:00:00.000Z");
    expect(sinceStart(prev, spec.margins?.markedAt).toISOString()).toBe(new Date(Date.parse(prev) - SINCE_MARGIN_DAYS * 86400_000).toISOString());
  });

  it("join requests (never restored) are re-read only when new or decided", () => {
    const spec = BACKUP_COLLECTIONS.find((s) => s.name === "joinRequests")!;
    expect(spec.restore).toBe("no");
    expect(spec.refresh).toEqual({ kind: "since", fields: ["createdAt", "decidedAt"] });
  });
});
