import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../locales");
const read = (l: string, f: string): Record<string, unknown> => JSON.parse(readFileSync(join(root, l, f), "utf8"));
const files = readdirSync(join(root, "en")).filter((f) => f.endsWith(".json"));

function flat(o: Record<string, unknown>, p = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === "object") Object.assign(out, flat(v as Record<string, unknown>, `${p}${k}.`));
    else out[`${p}${k}`] = String(v);
  }
  return out;
}
const holes = (s: string) => [...s.matchAll(/\{\{\s*(\w+)[^}]*\}\}/g)].map((m) => m[1]).sort().join(",");

describe("locales: hi and mr have every key of en", () => {
  for (const lang of ["hi", "mr"]) {
    for (const f of files) {
      it(`${lang}/${f}`, () => {
        const en = flat(read("en", f));
        const other = flat(read(lang, f));
        expect(Object.keys(en).filter((k) => !(k in other)), "missing keys").toEqual([]);
        expect(Object.keys(other).filter((k) => !(k in en)), "extra keys").toEqual([]);
        for (const [k, v] of Object.entries(other)) {
          expect(v.trim(), `${k} is empty`).not.toBe("");
          expect(holes(v), `${k} placeholders`).toBe(holes(en[k] ?? ""));
        }
      });
    }
  }
  it("no language folder has an extra file", () => {
    for (const lang of ["hi", "mr"]) expect(readdirSync(join(root, lang)).sort()).toEqual(readdirSync(join(root, "en")).sort());
  });
  it("plural keys come in _one and _other pairs (hi and mr have no other forms)", () => {
    for (const f of files) {
      const keys = Object.keys(flat(read("en", f)));
      for (const k of keys.filter((k) => k.endsWith("_one"))) expect(keys, `${f} ${k}`).toContain(k.replace(/_one$/, "_other"));
    }
  });
});
