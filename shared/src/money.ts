/** Money is always an integer number of paise. Never use floats for amounts. */
export type Paise = number;

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function assertPaise(n: number): asserts n is Paise {
  if (!Number.isSafeInteger(n)) throw new Error(`Amount must be whole paise, got ${n}`);
}

export function rupeesToPaise(rupees: number): Paise {
  return Math.round(rupees * 100);
}

/** ₹ with Indian grouping (₹1,25,000). Paise shown only when not a whole rupee. */
export function formatPaise(paise: Paise, opts: { sign?: boolean } = {}): string {
  assertPaise(paise);
  const abs = Math.abs(paise) / 100;
  const body = `₹${inr.format(abs)}`;
  if (paise < 0) return `−${body}`;
  return opts.sign && paise > 0 ? `+${body}` : body;
}

/** Bills round only the total, to the nearest rupee. */
export function roundToRupee(paise: Paise): Paise {
  return Math.round(paise / 100) * 100;
}
