/**
 * Small per-device memory (localStorage) of work already done for a business, so reopening the app does not
 * repeat whole-vendor reads or identical writes. One JSON object per business; each name keeps only its last value.
 */
const key = (bid: string) => `dd:once:${bid}`;

function read(bid: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(key(bid)) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export const lastDone = (bid: string, name: string): string | undefined => read(bid)[name];

export function markDone(bid: string, name: string, value: string) {
  try {
    localStorage.setItem(key(bid), JSON.stringify({ ...read(bid), [name]: value }));
  } catch {
    /* private mode or full storage: the work simply runs again next time */
  }
}

/** Forgets a done marker, so the work runs again (for example after a new customer or plan change). */
export function forget(bid: string, ...names: string[]) {
  try {
    const all = read(bid);
    names.forEach((n) => delete all[n]);
    localStorage.setItem(key(bid), JSON.stringify(all));
  } catch {
    /* nothing remembered, nothing to forget */
  }
}
