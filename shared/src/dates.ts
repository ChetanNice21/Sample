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

/** The last `n` months (YYYY-MM) in the business timezone, newest first: this month, the one before, ... */
export function recentMonths(n: number, tz: string = DEFAULT_TZ, now: Date = new Date()): string[] {
  let y = Number(today(tz, now).slice(0, 4));
  let m = Number(today(tz, now).slice(5, 7));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (--m === 0) {
      m = 12;
      y--;
    }
  }
  return out;
}

/** Calendar days from one instant's day to another's, both counted in the business timezone (not the device's). */
export function calendarDaysBetween(from: Date, to: Date, tz: string = DEFAULT_TZ): number {
  const utc = (k: DayKey) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  return Math.round((utc(dayKey(to, tz)) - utc(dayKey(from, tz))) / 86_400_000);
}
