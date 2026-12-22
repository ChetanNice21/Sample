/**
 * Helpers that keep Firestore reads and writes inside the free (Spark) plan: 50K reads and 20K writes a day
 * per project, shared by every vendor. See docs/FREE_PLAN_BUDGET.md.
 */
import type { Plan } from "./model";

/** Firestore allows at most 30 values in one `in` filter. */
export const IN_LIMIT = 30;

/** Splits a list into chunks of at most `size` (for `where(field, "in", chunk)` queries). */
export function chunks<T>(list: readonly T[], size = IN_LIMIT): T[][] {
  if (size < 1) throw new Error("size must be at least 1");
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Sum of `amountPaise` per customer (a calculated balance; never stored over an old one). */
export function sumByCustomer(entries: Iterable<{ customerId: string; amountPaise: number }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) out[e.customerId] = (out[e.customerId] ?? 0) + e.amountPaise;
  return out;
}

/** The plan in force per customer: the latest `effectiveFrom` (on or before `onDay` when given). */
export function latestPlans(plans: Iterable<Plan>, onDay?: string): Map<string, Plan> {
  const out = new Map<string, Plan>();
  for (const p of plans) {
    if (onDay && p.effectiveFrom > onDay) continue;
    const cur = out.get(p.customerId);
    if (!cur || p.effectiveFrom >= cur.effectiveFrom) out.set(p.customerId, p);
  }
  return out;
}

/**
 * A small in-memory cache with a time limit, so switching tabs does not read the same documents again.
 * `now` is injectable for tests. Writes that change cached data call `drop(prefix)`.
 */
export class TtlCache {
  private store = new Map<string, { at: number; value: Promise<unknown> }>();
  constructor(private now: () => number = () => Date.now()) {}

  /** Returns the cached promise for `key` if younger than `ttlMs`; otherwise runs `load`. A failed load is not kept. */
  get<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && this.now() - hit.at < ttlMs) return hit.value as Promise<T>;
    const value = load();
    this.store.set(key, { at: this.now(), value });
    value.catch(() => {
      if (this.store.get(key)?.value === value) this.store.delete(key);
    });
    return value;
  }

  /** True when `key` holds a value younger than `ttlMs` (no load is started). */
  has(key: string, ttlMs: number): boolean {
    const hit = this.store.get(key);
    return !!hit && this.now() - hit.at < ttlMs;
  }

  /** Forgets every key that starts with `prefix` (all keys when empty). */
  drop(prefix = "") {
    for (const k of [...this.store.keys()]) if (k.startsWith(prefix)) this.store.delete(k);
  }
}
