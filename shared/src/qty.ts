/** 1 -> "1", 1.5 -> "1.5", 0.25 -> "0.25". */
export function formatQty(q: number): string {
  return Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0+$/, "");
}
