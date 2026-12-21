/**
 * Holidays and out of stock (owner marks them in Settings > Holidays and stock).
 * One doc per day and scope: `businesses/{bid}/holidays/{date}_all` (nobody gets a delivery that day) or
 * `{date}_{itemId}` (that item is not delivered: a no-delivery day for one item, or out of stock).
 * The sheet turns them into skipped rows or removed lines, so bills (delivered days only) never charge them.
 */
import { addDays, format, parseISO } from "date-fns";
import type { DeliveryLine, DeliveryStatus, Schedule } from "./model";
import { isPausedOn } from "./orders";
import { isScheduledOn, isoWeekday } from "./schedule";

export interface Holiday {
  businessId: string;
  /** YYYY-MM-DD. */
  date: string;
  /** null = every customer and item. */
  itemId: string | null;
  kind: "holiday" | "outOfStock";
  note?: string | null;
  createdAt?: unknown;
}

export const HOLIDAY_NOTE = "Holiday";
export const OUT_OF_STOCK_NOTE = "Out of stock";
/** Most days one "add" can cover (a range of one-day docs), so one tap cannot write hundreds of docs. */
export const MAX_HOLIDAY_RANGE = 31;

export const holidayId = (date: string, itemId: string | null) => `${date}_${itemId ?? "all"}`;

/** Every day from `from` to `to`, both included (capped at MAX_HOLIDAY_RANGE). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = parseISO(from); format(d, "yyyy-MM-dd") <= to && out.length < MAX_HOLIDAY_RANGE; d = addDays(d, 1)) out.push(format(d, "yyyy-MM-dd"));
  return out;
}

/** What the holidays say about one day. */
export function holidayOn(holidays: Pick<Holiday, "date" | "itemId" | "kind">[], day: string): { all: Pick<Holiday, "kind"> | null; itemIds: Set<string>; kindOf: Map<string, Holiday["kind"]> } {
  let all = null as Pick<Holiday, "kind"> | null;
  const itemIds = new Set<string>();
  const kindOf = new Map<string, Holiday["kind"]>();
  for (const h of holidays) {
    if (h.date !== day) continue;
    if (h.itemId == null) all = all && all.kind === "holiday" ? all : h;
    else {
      itemIds.add(h.itemId);
      kindOf.set(h.itemId, h.kind);
    }
  }
  return { all, itemIds, kindOf };
}

export interface DayOutcome {
  /** pending = a delivery is expected; skipped = a row exists but nothing is delivered (billed 0); none = no row. */
  status: DeliveryStatus | "none";
  note: string | null;
  lines: DeliveryLine[];
}

/**
 * The single place that decides what one customer's row looks like on one day, before anyone marks it:
 * the business's delivery weekdays, the customer's schedule, holidays and out of stock, their pauses and their skip.
 * Order of precedence: not scheduled (no row) > holiday for all > pause > customer skip > per-item holiday / out of stock.
 */
export function dayOutcome(p: {
  day: string;
  businessDays: number[];
  schedule: Schedule;
  pauses: { from: string; to: string }[];
  holidays: Pick<Holiday, "date" | "itemId" | "kind">[];
  skip: boolean;
  lines: DeliveryLine[];
  notes: { holiday: string; paused: string; skipped: string };
}): DayOutcome {
  if (!p.businessDays.includes(isoWeekday(p.day)) || !isScheduledOn(p.schedule, p.day)) return { status: "none", note: null, lines: [] };
  const h = holidayOn(p.holidays, p.day);
  if (h.all) return { status: "skipped", note: h.all.kind === "outOfStock" ? OUT_OF_STOCK_NOTE : p.notes.holiday, lines: p.lines };
  if (isPausedOn(p.pauses, p.day)) return { status: "skipped", note: p.notes.paused, lines: p.lines };
  if (p.skip) return { status: "skipped", note: p.notes.skipped, lines: p.lines };
  const kept = p.lines.filter((l) => !h.itemIds.has(l.itemId));
  if (!kept.length) {
    const first = p.lines[0] ? h.kindOf.get(p.lines[0].itemId) : undefined;
    return { status: "skipped", note: first === "outOfStock" ? OUT_OF_STOCK_NOTE : p.notes.holiday, lines: p.lines };
  }
  return { status: "pending", note: null, lines: kept };
}
