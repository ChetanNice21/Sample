import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";

export const DEFAULT_TZ = "Asia/Kolkata";

/** A calendar day in the business timezone, as YYYY-MM-DD. */
export type DayKey = string;

export function dayKey(at: Date, tz: string = DEFAULT_TZ): DayKey {
  return format(new TZDate(at, tz), "yyyy-MM-dd");
}

export function today(tz: string = DEFAULT_TZ, now: Date = new Date()): DayKey {
  return dayKey(now, tz);
}

export function tomorrow(tz: string = DEFAULT_TZ, now: Date = new Date()): DayKey {
  return format(addDays(new TZDate(now, tz), 1), "yyyy-MM-dd");
}

export function monthKey(day: DayKey): string {
  return day.slice(0, 7);
}
