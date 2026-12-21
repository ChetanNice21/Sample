/** Units that convert into a bigger base unit of the same family. */
const SMALL_TO_BASE: Record<string, { base: string; factor: number }> = {
  ml: { base: "L", factor: 1000 },
  g: { base: "kg", factor: 1000 },
};

const norm = (u: string) => u.trim().toLowerCase();

/**
 * Reads a pack size label such as "500 ml", "1 L" or "2" into a quantity in the item's unit.
 * "500 ml" of a litre item is 0.5. Returns null when no number can be read.
 */
export function parsePackQty(label: string, itemUnit: string): number | null {
  const m = label.trim().replace(",", ".").match(/^(\d+(?:\.\d+)?)\s*([^\d\s].*)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!(n > 0)) return null;
  const typed = norm(m[2] ?? "");
  if (!typed) return n;
  const small = SMALL_TO_BASE[typed];
  if (small && norm(small.base) === norm(itemUnit)) return Math.round((n / small.factor) * 1e6) / 1e6;
  const big = Object.entries(SMALL_TO_BASE).find(([k, v]) => norm(v.base) === typed && k === norm(itemUnit));
  if (big) return Math.round(n * big[1].factor * 1e6) / 1e6;
  return n;
}

/** "42" or "42.50" rupees to whole paise; null when empty or not a positive amount. */
export function parseRupees(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const paise = Math.round(Number(s) * 100);
  return paise > 0 ? paise : null;
}

/** Minutes after midnight to "HH:MM" for <input type="time">, and back. */
export const minToTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const timeToMin = (t: string): number | null => {
  const m = t.match(/^(\d{2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
/** 330 -> "5:30 AM". */
export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}
