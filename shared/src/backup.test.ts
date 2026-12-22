import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  BACKUP_SPEC_VERSION,
  BACKUP_VERSION,
  BATCH_LOOKUPS,
  backupCounts,
  batchOps,
  canBuildOn,
  decodeValue,
  encodeValue,
  mergeSince,
  mergeWindow,
  planRestore,
  retentionDeletes,
  stableJson,
  validateBackup,
  windowStart,
  type BackupFile,
  type BackupGroup,
  type RestoreOp,
  type Snapshot,
} from "./backup";
import { dueFields, duesFromLedger } from "./ledger";

const ts = (s: number) => ({ $ts: [s, 0] });

function file(over: Partial<BackupFile> = {}, collections: BackupFile["collections"] = {}): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    specVersion: BACKUP_SPEC_VERSION,
    backupId: "b1",
    businessId: "biz",
    businessName: "Sharma Dairy",
    demo: false,
    kind: "manual",
    takenAt: "2026-12-18T17:30:00.000Z",
    day: "2026-12-18",
    reads: 10,
    incremental: false,
    business: { businessId: "biz", name: "Sharma Dairy", ownerUid: "owner" },
    collections,
    ...over,
  };
}
const snap = (collections: Snapshot["collections"] = {}, businessId = "biz", business: Snapshot["business"] = { businessId, name: "Sharma Dairy", ownerUid: "owner" }): Snapshot => ({ businessId, business, collections });
const ctx = { targetBid: "biz", targetDemo: false, uid: "owner" };
const roundTrip = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("backup values", () => {
  it("encodes timestamps and dates, drops undefined, keeps nesting", () => {
    const t = { seconds: 100, nanoseconds: 5, toMillis: () => 100000 };
    expect(encodeValue({ a: t, b: [t, undefined, 1], c: { d: "x", e: undefined }, f: null })).toEqual({ a: { $ts: [100, 5] }, b: [{ $ts: [100, 5] }, null, 1], c: { d: "x" }, f: null });
    expect(encodeValue(new Date(1500))).toEqual({ $ts: [1, 500_000_000] });
  });
  it("refuses values a JSON file cannot hold", () => {
    class Ref {}
    expect(() => encodeValue({ r: new Ref() })).toThrow();
    expect(() => encodeValue({ n: Number.NaN })).toThrow();
    expect(() => encodeValue({ x: { $ts: 1 } })).toThrow();
  });
  it("decodes back with the given timestamp maker", () => {
    const enc = roundTrip({ ...(encodeValue({ a: { seconds: 7, nanoseconds: 9, toMillis: () => 7000 } }) as object), l: [{ $ts: [1, 2] }] });
    expect(decodeValue(enc, (s, n) => `T${s}.${n}`)).toEqual({ a: "T7.9", l: ["T1.2"] });
  });
  it("stable JSON ignores key order", () => {
    expect(stableJson({ b: 1, a: { d: 2, c: [1, { y: 1, x: 2 }] } })).toBe(stableJson({ a: { c: [1, { x: 2, y: 1 }], d: 2 }, b: 1 }));
  });
});

describe("backup file checks (schema and versioning)", () => {
  it("accepts a good file and survives JSON", () => {
    const r = validateBackup(roundTrip(file({}, { customers: { c1: { businessId: "biz", name: "Patil" } } })));
    expect(r.ok).toBe(true);
  });
  it("refuses other files, newer versions and missing parts", () => {
    expect(validateBackup({ hello: 1 }).ok).toBe(false);
    expect(validateBackup(null).ok).toBe(false);
    const newer = validateBackup({ ...file(), version: BACKUP_VERSION + 1 });
    expect(newer.ok).toBe(false);
    if (!newer.ok) expect(newer.errors[0]).toMatch(/newer version/);
    expect(validateBackup({ ...file(), collections: undefined }).ok).toBe(false);
    expect(validateBackup({ ...file(), businessId: "" }).ok).toBe(false);
  });
  it("refuses sample data", () => {
    expect(validateBackup(file({ demo: true })).ok).toBe(false);
    expect(validateBackup(file({ business: { demo: true } })).ok).toBe(false);
  });
  it("refuses records of another business (vendor isolation)", () => {
    const r = validateBackup(file({}, { customers: { c1: { businessId: "other", name: "X" } } }));
    expect(r.ok).toBe(false);
  });
  it("refuses money entries the rules would refuse", () => {
    expect(validateBackup(file({}, { ledger: { e1: { businessId: "biz", customerId: "c1", type: "payment", amountPaise: 500, period: "2026-12" } } })).ok).toBe(false);
    expect(validateBackup(file({}, { ledger: { e1: { businessId: "biz", customerId: "c1", type: "bill", amountPaise: 1.5, period: "2026-12" } } })).ok).toBe(false);
    expect(validateBackup(file({}, { bills: { c1_2026_11: { businessId: "biz", charges: 0, ledgerEntryId: "x" } } })).ok).toBe(false);
  });
  it("warns about unknown parts instead of failing", () => {
    const r = validateBackup(file({}, { gadgets: { a: {} } }));
    expect(r.ok && r.warnings[0]).toMatch(/Unknown part/);
  });
  it("counts per collection", () => {
    const f = file({}, { customers: { a: {}, b: {} }, ledger: { p: { type: "payment" }, q: { type: "bill" } }, deliveries: { d: {} } });
    expect(backupCounts(f)).toMatchObject({ customers: 2, payments: 1, ledger: 2, deliveries: 1, bills: 0 });
  });
});

describe("building on the previous backup", () => {
  const now = new Date("2026-12-21T05:00:00Z");
  it("uses a recent backup of the same business and version only", () => {
    expect(canBuildOn(file(), "biz", now).ok).toBe(true);
    expect(canBuildOn(null, "biz", now).ok).toBe(false);
    expect(canBuildOn(file(), "other", now).ok).toBe(false);
    expect(canBuildOn(file({ specVersion: BACKUP_SPEC_VERSION + 1 }), "biz", now).ok).toBe(false);
    expect(canBuildOn(file({ takenAt: "2026-10-01T00:00:00Z" }), "biz", now).ok).toBe(false);
    expect(canBuildOn(file({ takenAt: "2026-12-25T00:00:00Z" }), "biz", now).ok).toBe(false);
  });
  it("window refresh replaces recent days (deletions included) and keeps older ones", () => {
    const prev = { old: { date: "2026-12-01", v: 1 }, recent: { date: "2026-12-19", v: 1 }, gone: { date: "2026-12-20", v: 1 } };
    const fresh = { recent: { date: "2026-12-19", v: 2 }, added: { date: "2026-12-22", v: 1 } };
    const from = windowStart("2026-12-21", 3);
    expect(from).toBe("2026-12-18");
    expect(mergeWindow(prev, fresh, "date", from)).toEqual({ old: prev.old, recent: fresh.recent, added: fresh.added });
  });
  it("since refresh replaces changed docs and keeps the rest", () => {
    expect(mergeSince({ a: { v: 1 }, b: { v: 1 } }, { b: { v: 2 }, c: { v: 1 } })).toEqual({ a: { v: 1 }, b: { v: 2 }, c: { v: 1 } });
  });
  it("window start crosses months and years", () => {
    expect(windowStart("2027-01-02", 7)).toBe("2026-12-26");
  });
});

describe("retention (30 daily, 12 monthly)", () => {
  const g = (day: string, hour = 10, kind: BackupGroup["kind"] = "auto"): BackupGroup => ({ backupId: `${day}T${hour}-${kind}`, takenAt: `${day}T${String(hour).padStart(2, "0")}:00:00Z`, day, kind });
  const days = (from: string, n: number) => {
    const out: string[] = [];
    const d = new Date(`${from}T00:00:00Z`);
    for (let i = 0; i < n; i++) {
      out.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() - 1);
    }
    return out;
  };
  const now = new Date("2026-12-21T12:00:00Z");

  it("keeps the last 30 days and one a month for 12 months", () => {
    const groups = days("2026-12-21", 500).map((d) => g(d));
    const del = new Set(retentionDeletes(groups, now).map((x) => x.day));
    const kept = groups.filter((x) => !del.has(x.day)).map((x) => x.day);
    // 30 latest days, plus the newest backup of each earlier month up to 12 months in total.
    expect(kept.slice(0, 30)).toEqual(days("2026-12-21", 30));
    const months = new Set(kept.map((d) => d.slice(0, 7)));
    expect(months.size).toBe(12);
    expect(kept).toContain("2026-10-31");
    expect(kept).toContain("2026-01-31");
    expect(kept).not.toContain("2025-12-31");
    // December and November are inside the 30 days, so 10 more months.
    expect(kept.length).toBe(30 + 10);
  });
  it("keeps only the newest backup of a day", () => {
    const groups = [g("2026-12-21", 9), g("2026-12-21", 18), g("2026-12-20", 9)];
    expect(retentionDeletes(groups, now).map((x) => x.backupId)).toEqual(["2026-12-21T9-auto"]);
  });
  it("keeps recent safety backups and always the newest", () => {
    const groups = [g("2026-12-21", 18), g("2026-12-21", 9, "safety"), g("2026-11-01", 9, "safety")];
    const del = retentionDeletes(groups, now, { daily: 1, monthly: 0, safetyDays: 30 }).map((x) => x.backupId);
    expect(del).toEqual(["2026-11-01T9-safety"]);
    expect(retentionDeletes([g("2020-01-01")], now, { daily: 0, monthly: 0, safetyDays: 0 })).toEqual([]);
  });
  it("never deletes groups with an unreadable date", () => {
    expect(retentionDeletes([{ backupId: "x", takenAt: "nope", day: "?", kind: "auto" }, g("2026-12-21")], now)).toEqual([]);
  });
});

describe("restore plan", () => {
  const cust = (name: string, extra: Record<string, unknown> = {}) => ({ businessId: "biz", name, status: "active", ...extra });
  const entry = (customerId: string, type: string, amountPaise: number, period: string, extra: Record<string, unknown> = {}) => ({ businessId: "biz", customerId, type, amountPaise, period, createdBy: "owner", createdAt: ts(1), ...extra });

  it("refuses sample data, demo targets and another vendor's data in a used business", () => {
    expect(planRestore(file({ demo: true }), snap(), ctx).ok).toBe(false);
    expect(planRestore(file(), snap(), { ...ctx, targetDemo: true }).ok).toBe(false);
    const other = file({ businessId: "other" });
    const used = snap({ customers: { c9: cust("Someone") } });
    const r = planRestore(other, used, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/another business/);
  });

  it("into a new empty business: every record moves to it and customer links are dropped", () => {
    const src = file({ businessId: "old" }, {
      customers: { c1: { ...cust("Patil", { linkedUid: "u1" }), businessId: "old" } },
      plans: { p1: { businessId: "old", customerId: "c1", customerUid: "u1" } },
      ledger: { open_c1_1: { ...entry("c1", "openingDue", 50000, "before", { customerUid: "u1" }), businessId: "old" } },
    });
    const r = planRestore(src, snap({}, "new", { businessId: "new" }), { ...ctx, targetBid: "new" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.crossBusiness).toBe(true);
    for (const op of r.plan.ops) if (op.coll) expect(op.data.businessId).toBe("new");
    const c = r.plan.ops.find((o) => o.coll === "customers")!;
    expect(c.data.linkedUid).toBeUndefined();
    expect(r.plan.ops.find((o) => o.coll === "plans")!.data.customerUid).toBeUndefined();
    expect(r.plan.ops.find((o) => o.coll === "ledger")!.data.customerUid).toBeUndefined();
  });

  it("never deletes, changes back edited records and adds missing ones", () => {
    const src = file({}, { customers: { c1: cust("Patil"), c2: cust("Khan") }, items: { milk: { businessId: "biz", name: "Milk" } } });
    const cur = snap({ customers: { c1: cust("Patil EDITED", { dues: { debits: {}, credits: 0 }, duePaise: 0, dueSince: null }), c3: cust("New since") }, items: { milk: { businessId: "biz", name: "Milk" } } });
    const r = planRestore(src, cur, ctx);
    if (!r.ok) throw new Error(r.error);
    const sets = r.plan.ops.filter((o) => o.type === "set").map((o) => `${o.coll}/${o.id}`);
    expect(sets).toEqual(["customers/c1", "customers/c2"]);
    const imp = r.plan.impact.find((i) => i.name === "customers")!;
    expect(imp).toMatchObject({ add: 1, change: 1, newer: 1 });
    expect(r.plan.impact.find((i) => i.name === "items")).toMatchObject({ same: 1, add: 0, change: 0 });
  });

  it("keeps an existing customer's createdAt and source (the rules refuse changing them)", () => {
    const src = file({}, { customers: { c1: cust("Patil", { createdAt: ts(100), source: "manual" }), c2: cust("Khan", { createdAt: ts(200), source: "import" }) } });
    const cur = snap({ customers: { c1: cust("Patil EDITED", { createdAt: ts(999), source: "import" }) } });
    const r = planRestore(src, cur, ctx);
    if (!r.ok) throw new Error(r.error);
    const c1 = r.plan.ops.find((o) => o.id === "c1")!.data;
    expect(c1).toMatchObject({ name: "Patil", createdAt: ts(999), source: "import" });
    // A customer missing today is created as in the backup.
    expect(r.plan.ops.find((o) => o.id === "c2")!.data).toMatchObject({ createdAt: ts(200), source: "import" });
    // A current doc without the fields gets none, so nothing protected is added either.
    const bare = planRestore(src, snap({ customers: { c1: cust("Old") } }), ctx);
    if (!bare.ok) throw new Error(bare.error);
    const d = bare.plan.ops.find((o) => o.id === "c1")!.data;
    expect("createdAt" in d || "source" in d).toBe(false);
  });

  it("keeps a customer's current app link on the same business", () => {
    const r = planRestore(file({}, { customers: { c1: cust("Patil") } }), snap({ customers: { c1: cust("Patil", { linkedUid: "u1" }) } }), ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops[0]!.data.linkedUid).toBe("u1");
  });

  it("records of a customer linked now keep their customerUid, even if the backup predates the link", () => {
    const d = { businessId: "biz", date: "2026-12-01", customerId: "c1", status: "delivered" };
    const src = file({}, { customers: { c1: cust("Patil") }, deliveries: { "2026-12-01_c1": d } });
    const cur = snap({ customers: { c1: cust("Patil", { linkedUid: "u1" }) }, deliveries: { "2026-12-01_c1": { ...d, status: "notDelivered" } } });
    const r = planRestore(src, cur, ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops.find((o) => o.coll === "deliveries")!.data).toMatchObject({ status: "delivered", customerUid: "u1" });
  });

  it("ledger is create-only: existing entries are never rewritten, newer ones stay", () => {
    const src = file({}, {
      customers: { c1: cust("Patil") },
      ledger: { open_c1_1: entry("c1", "openingDue", 50000, "before"), pay_x: entry("c1", "payment", -20000, "2026-12") },
    });
    const cur = snap({
      customers: { c1: cust("Patil") },
      ledger: { open_c1_1: entry("c1", "openingDue", 99999, "before"), pay_new: entry("c1", "payment", -10000, "2026-12") },
    });
    const r = planRestore(src, cur, ctx);
    if (!r.ok) throw new Error(r.error);
    const ledgerOps = r.plan.ops.filter((o) => o.coll === "ledger");
    expect(ledgerOps.map((o) => o.id)).toEqual(["pay_x"]);
    expect(ledgerOps[0]!.data.createdBy).toBe("owner");
    expect(r.plan.impact.find((i) => i.name === "ledger")).toMatchObject({ add: 1, kept: 1, newer: 1 });
  });

  it("recomputes dues from the ledger as it will be (dues recompute)", () => {
    const src = file({}, {
      customers: { c1: cust("Patil", { duePaise: 123 }) },
      ledger: { bill_c1_2026_10: entry("c1", "openingDue", 60000, "2026-10"), pay_a: entry("c1", "payment", -10000, "2026-11") },
    });
    const cur = snap({
      customers: { c1: cust("Patil"), c2: cust("Added since", { dues: { debits: {}, credits: 0 }, duePaise: 0, dueSince: null }) },
      ledger: { pay_b: entry("c1", "payment", -5000, "2026-12"), open_c2: entry("c2", "openingDue", 7000, "before") },
    });
    const r = planRestore(src, cur, ctx);
    if (!r.ok) throw new Error(r.error);
    const c1 = r.plan.ops.find((o) => o.coll === "customers" && o.id === "c1")!;
    const truth = duesFromLedger([
      { type: "openingDue", amountPaise: 60000, period: "2026-10" },
      { type: "payment", amountPaise: -10000, period: "2026-11" },
      { type: "payment", amountPaise: -5000, period: "2026-12" },
    ]);
    expect(c1.data.dues).toEqual(truth);
    expect(c1.data.duePaise).toBe(45000);
    expect(c1.data.dueSince).toBe(dueFields(truth).dueSince);
    // A customer added since the backup keeps their record, but a stale dues cache is fixed.
    const c2 = r.plan.ops.find((o) => o.coll === "customers" && o.id === "c2")!;
    expect(c2.type).toBe("update");
    expect(c2.data.duePaise).toBe(7000);
    expect(r.plan.duesFixed).toBe(2);
  });

  it("restores a missing bill with its ledger entry in the same batch", () => {
    const bill = { businessId: "biz", customerId: "c1", month: "2026-11", charges: 90000, ledgerEntryId: "bill_c1_2026-11" };
    const src = file({}, { customers: { c1: cust("Patil") }, bills: { "c1_2026-11": bill }, ledger: { "bill_c1_2026-11": entry("c1", "bill", 90000, "2026-11") } });
    const r = planRestore(src, snap({ customers: { c1: cust("Patil") } }), ctx);
    if (!r.ok) throw new Error(r.error);
    const iBill = r.plan.ops.findIndex((o) => o.coll === "bills");
    const iEntry = r.plan.ops.findIndex((o) => o.coll === "ledger");
    expect(iBill).toBeGreaterThanOrEqual(0);
    const batchOf = (i: number) => r.plan.batches.findIndex((b) => b.includes(i));
    expect(batchOf(iBill)).toBe(batchOf(iEntry));
  });

  it("skips a bill entry whose bill is missing or different", () => {
    const src = file({}, { ledger: { "bill_c1_2026-11": entry("c1", "bill", 90000, "2026-11") } });
    const r = planRestore(src, snap(), ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops.filter((o) => o.coll === "ledger")).toEqual([]);
    expect(r.plan.warnings[0]).toMatch(/skipped/);
  });

  it("keeps a claim pairing only when the confirmed claim is there", () => {
    const pay = entry("c1", "payment", -5000, "2026-12", { claimId: "k1" });
    const ok = planRestore(file({}, { ledger: { pay_k1: pay } }), snap({ paymentClaims: { k1: { customerId: "c1", status: "confirmed", confirmedPaise: 5000 } } }), ctx);
    const missing = planRestore(file({}, { ledger: { pay_k1: pay } }), snap(), ctx);
    if (!ok.ok || !missing.ok) throw new Error("plan");
    expect(ok.plan.ops[0]!.data.claimId).toBe("k1");
    expect(missing.plan.ops[0]!.data.claimId).toBeUndefined();
    expect(missing.plan.ops[0]!.data.restoredClaimId).toBe("k1");
  });

  it("deliveries keep their existing builtAt (the rules forbid changing it); rates are create-only", () => {
    const d = { businessId: "biz", date: "2026-12-18", customerId: "c1", status: "delivered", builtAt: ts(5) };
    const src = file({}, { deliveries: { "2026-12-18_c1": d }, rates: { r1: { businessId: "biz", amount: 3000 } } });
    const cur = snap({ deliveries: { "2026-12-18_c1": { ...d, status: "notDelivered", builtAt: ts(9) } }, rates: { r1: { businessId: "biz", amount: 9999 } } });
    const r = planRestore(src, cur, ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops.map((o) => o.coll)).toEqual(["deliveries"]);
    expect(r.plan.ops[0]!.data).toMatchObject({ status: "delivered", builtAt: ts(9) });
    expect(r.plan.impact.find((i) => i.name === "rates")).toMatchObject({ kept: 1 });
  });

  it("does not write customers' own records (claims, complaints, one-time orders)", () => {
    const src = file({}, { paymentClaims: { k: { businessId: "biz" } }, complaints: { x: { businessId: "biz" } }, oneTimeOrders: { o: { businessId: "biz" } } });
    const r = planRestore(src, snap(), ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops).toEqual([]);
  });

  it("restores business settings but never identity, flags or bookkeeping", () => {
    const src = file({ business: { businessId: "biz", ownerUid: "x", demo: false, name: "Old name", closedThrough: "2026-11", lastBackupAt: ts(1) } });
    const r = planRestore(src, snap({}, "biz", { businessId: "biz", ownerUid: "owner", name: "New", closedThrough: "2026-10" }), ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.ops).toEqual([{ type: "update", coll: "", id: "", data: { name: "Old name", closedThrough: "2026-11" }, lookups: 0 }]);
  });
});

describe("batching", () => {
  it("caps ops and rule lookups per batch and never splits a unit", () => {
    const ops: RestoreOp[] = [];
    for (let i = 0; i < 20; i++) {
      ops.push({ type: "set", coll: "bills", id: `b${i}`, data: {}, lookups: 1, unit: `u${i}` });
      ops.push({ type: "set", coll: "ledger", id: `l${i}`, data: {}, lookups: 1, unit: `u${i}` });
    }
    for (let i = 0; i < 900; i++) ops.push({ type: "set", coll: "deliveries", id: `d${i}`, data: {}, lookups: 0 });
    const batches = batchOps(ops);
    expect(batches.flat()).toEqual(ops.map((_, i) => i));
    for (const b of batches) {
      expect(b.length).toBeLessThanOrEqual(400);
      expect(b.reduce((n, i) => n + ops[i]!.lookups, 0)).toBeLessThanOrEqual(BATCH_LOOKUPS);
      const units = new Set(b.map((i) => ops[i]!.unit).filter(Boolean));
      for (const u of units) expect(ops.filter((o) => o.unit === u).length).toBe(b.filter((i) => ops[i]!.unit === u).length);
    }
  });
});
