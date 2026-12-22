import { describe, expect, it } from "vitest";
import {
  EMPTY_DUES,
  fileAreaIds,
  findArea,
  IMPORT_BATCH_ROWS,
  IMPORT_MAX_ROWS,
  applyEntry,
  duesDelta,
  guessMapping,
  importDueEntryId,
  ledgerEntryError,
  normalizePhone,
  parseCsv,
  parseDuePaise,
  planBatches,
  problemRowsCsv,
  safeCell,
  summarize,
  toCsv,
  validateRows,
  type ImportContext,
  type ImportMapping,
} from "./index";

const ctx: ImportContext = {
  areas: [
    { id: "a1", name: "Green Valley", kind: "society", wings: [{ id: "w1", name: "Wing A" }, { id: "w2", name: "Wing B" }] },
    { id: "a2", name: "Sunrise", kind: "society", wings: [] },
    { id: "a3", name: "Old Town", kind: "houses", wings: [] },
  ],
  items: [
    { id: "i1", name: "Milk - Cow", active: true, packSizes: [{ id: "p1", label: "1 L", qty: 1 }, { id: "p2", label: "500 ml", qty: 0.5 }] },
    { id: "i2", name: "Curd", active: false, packSizes: [{ id: "p3", label: "400 g", qty: 0.4 }] },
  ],
};
const headers = ["Customer Name", "Mobile No", "Society", "Wing", "Flat No", "Plan", "Pack Size", "Qty", "Schedule", "Due"];
const m = guessMapping(headers);
const none = new Set<string>();
const row = (o: Partial<Record<string, string>> = {}) => {
  const base: Record<string, string> = { n: "Mr. Patil", p: "98765 43210", s: "Green Valley", w: "Wing A", f: "302", i: "Milk - Cow", k: "1 L", q: "2", c: "Daily", d: "1,200" };
  const v = { ...base, ...o };
  return [v.n!, v.p!, v.s!, v.w!, v.f!, v.i!, v.k!, v.q!, v.c!, v.d!];
};

describe("parseCsv", () => {
  it("handles BOM, quotes, commas, doubled quotes, line breaks and CRLF", () => {
    const text = '\ufeffName,Note\r\n"Patil, R","said ""hi"""\r\n"Two\nlines",x\r\n';
    expect(parseCsv(text)).toEqual([["Name", "Note"], ["Patil, R", 'said "hi"'], ["Two\nlines", "x"]]);
  });
  it("detects semicolon and tab delimiters and drops blank lines", () => {
    expect(parseCsv("a;b\n1;2\n\n")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("keeps a last line without a newline and empty cells", () => {
    expect(parseCsv("a,b,c\n1,,3")).toEqual([["a", "b", "c"], ["1", "", "3"]]);
  });
});

describe("guessMapping", () => {
  it("maps common headers and uses each column once", () => {
    expect(m).toMatchObject({ name: 0, phone: 1, area: 2, wing: 3, flat: 4, item: 5, pack: 6, qty: 7, schedule: 8, openingDue: 9 });
    expect(new Set(Object.values(m)).size).toBe(Object.values(m).length);
  });
  it("leaves unknown columns unmapped", () => {
    expect(guessMapping(["Foo", "Bar"])).toEqual({});
  });
});

describe("cell parsing", () => {
  it("normalizes Indian phone formats", () => {
    for (const p of ["98765 43210", "+91 98765-43210", "919876543210", "09876543210", "98765 43210.0", "(98765) 43210"]) {
      expect(normalizePhone(p)).toEqual({ ok: true, phone: "9876543210" });
    }
    expect(normalizePhone("")).toEqual({ ok: true, phone: null });
    for (const p of ["12345", "5876543210", "98765432101", "abc"]) expect(normalizePhone(p)).toEqual({ ok: false });
  });
  it("reads money as whole paise and rejects floats that are not money", () => {
    expect(parseDuePaise("₹1,200")).toEqual({ ok: true, paise: 120000 });
    expect(parseDuePaise("1,20,000.5")).toEqual({ ok: true, paise: 12000050 });
    expect(parseDuePaise("0.29")).toEqual({ ok: true, paise: 29 });
    expect(parseDuePaise("")).toEqual({ ok: true, paise: null });
    expect(parseDuePaise("0")).toEqual({ ok: true, paise: null });
    for (const v of ["-5", "1.234", "abc", "1e3"]) expect(parseDuePaise(v)).toEqual({ ok: false });
  });
});

describe("validateRows", () => {
  it("accepts a good row and builds the customer, plan and due", () => {
    const [r] = validateRows([row()], m, ctx, none);
    expect(r).toMatchObject({ status: "ok", problems: [], duePaise: 120000, schedule: { kind: "daily" } });
    expect(r!.customer).toMatchObject({ name: "Mr. Patil", phone: "9876543210", areaId: "a1", wingId: "w1", flat: "302", houseNo: null });
    expect(r!.items).toEqual([{ itemId: "i1", packSizeId: "p1", qty: 2 }]);
  });
  it("matches society, wing, item and pack case-insensitively and without 'Wing'", () => {
    const [r] = validateRows([row({ s: " green  valley ", w: "b", i: "milk - cow", k: "500ML", c: "Alternate days" })], m, ctx, none);
    expect(r).toMatchObject({ status: "ok", schedule: { kind: "alternate" } });
    expect(r!.customer!.wingId).toBe("w2");
    expect(r!.items![0]!.packSizeId).toBe("p2");
  });
  it("reports every problem on a bad row", () => {
    const [r] = validateRows([row({ n: "A", p: "123", s: "Nowhere", d: "-5" })], m, ctx, none);
    expect(r!.status).toBe("invalid");
    expect(r!.problems.length).toBeGreaterThanOrEqual(4);
  });
  it("needs a wing when the society has wings, and a flat", () => {
    expect(validateRows([row({ w: "" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ f: "" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ s: "Sunrise", w: "", f: "5" })], m, ctx, none)[0]!.status).toBe("ok");
  });
  it("uses the flat column as the house number for house areas", () => {
    const [r] = validateRows([row({ s: "Old Town", w: "", f: "14" })], m, ctx, none);
    expect(r!.customer).toMatchObject({ houseNo: "14", flat: null, wingId: null });
  });
  it("rejects unknown, inactive or pack-less items, bad quantity and schedule; blank plan is fine", () => {
    expect(validateRows([row({ i: "Curd" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ i: "Ghee" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ k: "2 L" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ q: "0" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ q: "1.5" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ c: "Mondays" })], m, ctx, none)[0]!.status).toBe("invalid");
    expect(validateRows([row({ i: "", k: "", q: "" })], m, ctx, none)[0]).toMatchObject({ status: "ok", items: [] });
  });
  it("detects a duplicate inside the file (second one is skipped) and spacing/case differences", () => {
    const rows = validateRows([row(), row({ n: "Someone else", f: " 302 " }), row({ f: "303" })], m, ctx, none);
    expect(rows.map((r) => r.status)).toEqual(["ok", "duplicateInFile", "ok"]);
    expect(rows[1]!.problems[0]).toContain("row 2");
  });
  it("detects an existing customer at the same address and leaves it alone", () => {
    const first = validateRows([row()], m, ctx, none)[0]!;
    const rows = validateRows([row(), row({ f: "9" })], m, ctx, new Set([first.key!]));
    expect(rows.map((r) => r.status)).toEqual(["existing", "ok"]);
  });
  it("limits one run to IMPORT_MAX_ROWS and marks the rest for the next run", () => {
    const many = Array.from({ length: IMPORT_MAX_ROWS + 5 }, (_, i) => row({ f: String(1000 + i) }));
    const rows = validateRows(many, m, ctx, none);
    const s = summarize(rows);
    expect(s.add).toBe(IMPORT_MAX_ROWS);
    expect(s.later).toBe(5);
    expect(rows.at(-1)!.status).toBe("later");
  });
  it("numbers lines like the sheet (header is line 1)", () => {
    expect(validateRows([row(), row({ n: "" })], m, ctx, none).map((r) => r.line)).toEqual([2, 3]);
  });
});

describe("idempotent ids and batches", () => {
  it("gives the same id for the same address however it is typed, and different ids otherwise", () => {
    const a = validateRows([row()], m, ctx, none)[0]!;
    const b = validateRows([row({ f: " 302 ", n: "Other" })], m, ctx, none)[0]!;
    const c = validateRows([row({ f: "3-02" })], m, ctx, none)[0]!;
    const d = validateRows([row({ f: "303" })], m, ctx, none)[0]!;
    expect(a.id).toBe(b.id);
    expect(a.id).toBe(c.id); // punctuation does not make a different flat
    expect(a.id).not.toBe(d.id);
    expect(a.id).toMatch(/^imp_[A-Za-z0-9._~-]+$/);
    expect(a.id).not.toContain("/");
  });
  it("splits rows into batches of the set size, in file order, only the rows that will be added", () => {
    const many = Array.from({ length: 120 }, (_, i) => row({ f: String(1000 + i) }));
    many.splice(3, 0, row({ n: "" }));
    const batches = planBatches(validateRows(many, m, ctx, none));
    expect(batches.map((b) => b.length)).toEqual([IMPORT_BATCH_ROWS, IMPORT_BATCH_ROWS, 20]);
    expect(batches.flat()).toHaveLength(120);
    expect(batches[0]![0]!.line).toBe(2);
    expect(batches.every((b) => b.length * 4 <= 500)).toBe(true);
  });
  it("planning the same file twice gives identical ids (a re-run writes the same documents)", () => {
    const rows = [row(), row({ f: "5" })];
    const ids = (r: ReturnType<typeof validateRows>) => planBatches(r).flat().map((w) => w.id);
    expect(ids(validateRows(rows, m, ctx, none))).toEqual(ids(validateRows(rows, m, ctx, none)));
  });
  it("after a run, the same file shows every row as existing and plans nothing", () => {
    const first = validateRows([row(), row({ f: "5" })], m, ctx, none);
    const keys = new Set(first.map((r) => r.key!));
    const again = validateRows([row(), row({ f: "5" })], m, ctx, keys);
    expect(planBatches(again)).toEqual([]);
    expect(summarize(again).existing).toBe(2);
  });
});

describe("opening dues as ledger entries", () => {
  it("each opening due is one create-only debit with a deterministic id, in the dues cache as 'before'", () => {
    const [w] = planBatches(validateRows([row({ d: "1,234.50" })], m, ctx, none)).flat();
    expect(w!.duePaise).toBe(123450);
    const entry = { id: importDueEntryId(w!.id), type: "openingDue" as const, amountPaise: w!.duePaise!, period: "before" };
    expect(entry.id).toBe(`open_${w!.id}_1`);
    expect(ledgerEntryError(entry)).toBeNull();
    expect(duesDelta(entry)).toEqual({ period: "before", debit: 123450 });
    expect(applyEntry(EMPTY_DUES, entry)).toEqual({ debits: { before: 123450 }, credits: 0 });
  });
  it("no due means no ledger entry", () => {
    const [w] = planBatches(validateRows([row({ d: "" })], m, ctx, none)).flat();
    expect(w!.duePaise).toBeNull();
  });
  it("counts the writes a run can make", () => {
    const s = summarize(validateRows([row(), row({ f: "5", d: "", i: "", k: "", q: "" })], m, ctx, none));
    expect(s).toMatchObject({ add: 2, withDues: 1, writes: 4 + 1 });
  });
});

describe("export safety", () => {
  it("prefixes cells that start with = + - @ (and tab or CR) so spreadsheets do not run them", () => {
    for (const v of ["=SUM(A1)", "+91 98765", "-5 off", "@cmd", "\tx", "\rx"]) expect(safeCell(v)).toBe(`'${v}`);
    expect(safeCell("Patil")).toBe("Patil");
    expect(safeCell(-120)).toBe(-120);
    expect(safeCell(null)).toBe("");
  });
  it("writes CSV with BOM, CRLF, quoted commas and quotes, and safe cells", () => {
    const csv = toCsv([["Name", "Note"], ['=HYPERLINK("x")', "a, b"], ["पाटील", 'say "hi"'], ["n", -5]]);
    expect(csv.startsWith("\ufeff")).toBe(true);
    expect(csv).toBe('\ufeffName,Note\r\n"\'=HYPERLINK(""x"")","a, b"\r\nपाटील,"say ""hi"""\r\nn,-5\r\n');
  });
  it("round-trips through parseCsv", () => {
    const rows = [["a", "b,c", 'd"e'], ["", "line\nbreak", "x"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it("the problem-rows file lists only rows that are not added, with the reason, and is formula-safe", () => {
    const rows = validateRows([row(), row({ n: "=evil()", s: "Nowhere" })], m, ctx, none);
    const csv = problemRowsCsv(headers, rows);
    const parsed = parseCsv(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[1]![0]).toBe("'=evil()");
    expect(parsed[0]!.slice(-3)).toEqual(["Row in file", "Status", "Problem"]);
    expect(parsed[1]!.at(-3)).toBe("3");
  });
});

it("mapping can be changed by the owner (swapped columns)", () => {
  const swapped: ImportMapping = { ...m, name: 4, flat: 0 };
  const [r] = validateRows([["302", "98765 43210", "Green Valley", "Wing A", "Mr. Patil", "", "", "", "", ""]], swapped, ctx, none);
  expect(r!.customer).toMatchObject({ name: "Mr. Patil", flat: "302" });
});

describe("Step 5 review: validation edge cases", () => {
  it("phones: 0091, Excel number text, Devanagari or too long digits", () => {
    expect(normalizePhone("0091 98765 43210")).toEqual({ ok: true, phone: "9876543210" });
    expect(normalizePhone("9876543210.0")).toEqual({ ok: true, phone: "9876543210" });
    expect(normalizePhone("९८७६५४३२१०").ok).toBe(false);
    expect(normalizePhone("98765432101234567890").ok).toBe(false);
    expect(normalizePhone("5876543210").ok).toBe(false);
  });
  it("money: huge, negative, NaN-like and exponent values are refused; paise are exact", () => {
    for (const v of ["-100", "1e5", "NaN", "Infinity", "(100)", "99999999999999999999", "10000000.01", "12.345", "."]) expect(parseDuePaise(v).ok).toBe(false);
    expect(parseDuePaise("10000000")).toEqual({ ok: true, paise: 1_000_000_000 });
    expect(parseDuePaise("0.10")).toEqual({ ok: true, paise: 10 });
    expect(parseDuePaise("Rs. 1,20,000.5")).toEqual({ ok: true, paise: 12_000_050 });
  });
  it("long strings are refused per field, not truncated", () => {
    const [r] = validateRows([row({ n: "x".repeat(81), f: "1".repeat(21) })], m, ctx, none);
    expect(r!.status).toBe("invalid");
    expect(r!.problems.join(" ")).toMatch(/80 characters.*Flat number is too long/);
  });
  it("control characters and zero-width spaces are cleaned; ZWJ in Marathi is kept", () => {
    const [r] = validateRows([row({ n: "Mr.\u200b Pa\u0007til", f: "\ufeff302" }), row({ n: "क्\u200dष", f: "303" })], m, ctx, none);
    expect(r!.customer).toMatchObject({ name: "Mr. Pa til", flat: "302" });
    // eslint-disable-next-line no-control-regex -- checking control characters are gone
    expect(r!.customer!.name).not.toMatch(/[\u0000-\u001f\u200b]/);
  });
  it("Devanagari names keep their vowel signs when compared (no false duplicates)", () => {
    const dev: ImportContext = { ...ctx, areas: [...ctx.areas, { id: "a9", name: "नाम सोसायटी", kind: "society", wings: [] }, { id: "a8", name: "नम सोसायटी", kind: "society", wings: [] }] };
    expect(findArea(dev.areas, "नम सोसायटी")?.id).toBe("a8");
    expect(findArea(dev.areas, "नाम  सोसायटी")?.id).toBe("a9");
    // Composed and decomposed forms, and full-width digits, are the same flat.
    const rows = validateRows([row({ s: "Sunrise", w: "", f: "３０２" }), row({ s: "Sunrise", w: "", f: "302", n: "Other" })], m, dev, none);
    expect(rows.map((x) => x.status)).toEqual(["ok", "duplicateInFile"]);
  });
  it("formula injection both ways: an exported cell imports back without the apostrophe", () => {
    const exported = parseCsv(toCsv([headers, row({ n: "=Patil", p: "+91 98765 43210" })]));
    const [r] = validateRows(exported.slice(1), m, ctx, none);
    expect(r!.customer).toMatchObject({ name: "=Patil", phone: "9876543210" });
    // A name that just starts with an apostrophe is kept as typed.
    const [q] = validateRows([row({ n: "'Ravi" })], m, ctx, none);
    expect(q!.customer!.name).toBe("'Ravi");
  });
  it("plain numbers written as text are not prefixed (negative dues stay numbers)", () => {
    for (const v of ["-500.00", "1200.50", "+919800000001", "0"]) expect(safeCell(v)).toBe(v);
    for (const v of ["-1+2", "+1)", "-A1", "=1"]) expect(safeCell(v)).toBe(`'${v}`);
  });
});

describe("Step 5 review: duplicates", () => {
  it("the societies read for the duplicate check are matched like the rows (punctuation and spacing variants)", () => {
    const rows = [row({ s: "green-valley" }), row({ s: "GREENVALLEY" }), row({ s: " sun rise " }), row({ s: "Nowhere" })];
    expect(fileAreaIds(rows, m, ctx.areas).sort()).toEqual(["a1", "a2"]);
    // Every row that validates names a society whose customers were read.
    const ids = new Set(fileAreaIds(rows, m, ctx.areas));
    for (const r of validateRows(rows, m, ctx, none)) if (r.customer) expect(ids.has(r.customer.areaId)).toBe(true);
  });
  it("an existing customer typed with a different case, spacing or wing word is still found", () => {
    const [first] = validateRows([row()], m, ctx, none);
    const [again] = validateRows([row({ s: "  green valley", w: "a", f: " 302 " })], m, ctx, new Set([first!.key!]));
    expect(again!.status).toBe("existing");
    expect(again!.id).toBe(first!.id);
  });
  it("ids never collide across societies, wings, flats and houses, and hold only safe characters", () => {
    const ids = validateRows(
      [row(), row({ w: "Wing B" }), row({ f: "3020" }), row({ s: "Sunrise", w: "" }), row({ s: "Old Town", w: "", f: "302" }), row({ f: "302/A" }), row({ f: "302 A" })],
      m, ctx, none,
    ).map((r) => r.id);
    expect(new Set(ids.slice(0, 6)).size).toBe(6);
    // "302/A" and "302 A" are the same flat (punctuation ignored, documented).
    expect(ids[5]).toBe(ids[6]);
    for (const id of ids) expect(id).toMatch(/^imp_[A-Za-z0-9._~-]+$/);
  });
});

describe("Step 5 review: write cost per batch", () => {
  it("a batch never exceeds Firestore's 500 operations and a run stays far inside the daily writes", () => {
    const rows = validateRows(Array.from({ length: 250 }, (_, i) => row({ f: String(1000 + i) })), m, ctx, none);
    const batches = planBatches(rows);
    for (const b of batches) {
      const ops = b.reduce((n, w) => n + 1 + (w.items.length ? 1 : 0) + (w.duePaise ? 2 : 0), 0);
      expect(ops).toBeLessThanOrEqual(500);
    }
    expect(summarize(rows).writes).toBeLessThanOrEqual(IMPORT_MAX_ROWS * 4);
    expect(summarize(rows).later).toBe(50);
  });
});
