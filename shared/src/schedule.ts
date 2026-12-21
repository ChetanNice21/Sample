import { differenceInCalendarDays, getISODay, parseISO } from "date-fns";
import type { Schedule } from "./model";

/** ISO weekday of a YYYY-MM-DD day: 1 = Monday ... 7 = Sunday. */
export const isoWeekday = (day: string): number => getISODay(parseISO(day));

/** Does a customer's schedule include this day? Business delivery days are checked separately. */
export function isScheduledOn(schedule: Schedule, day: string): boolean {
  const wd = isoWeekday(day);
  switch (schedule.kind) {
    case "daily":
      return true;
    case "weekdays":
      return wd <= 5;
    case "sundays":
      return wd === 7;
    case "alternate": {
      if (!schedule.anchor) return true;
      const diff = differenceInCalendarDays(parseISO(day), parseISO(schedule.anchor));
      return diff >= 0 && diff % 2 === 0;
    }
  }
}
