import { today } from "@doordelee/shared";
import { useEffect, useState } from "react";

/** Minutes since midnight in the business timezone (e.g. 21:30 IST = 1290). */
export function minutesNow(tz: string, now: Date = new Date()): number {
  const [h = 0, m = 0] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz })
    .format(now)
    .split(":")
    .map(Number);
  return h * 60 + m;
}

/**
 * Today's date key in the business timezone, kept current: it rolls over at midnight while the app is
 * open, and is checked again when the app comes back to the foreground (phones pause timers).
 * Also returns the minutes-of-day so callers can react to the cutoff time.
 */
export function useToday(tz: string): { date: string; minutes: number } {
  const read = () => ({ date: today(tz), minutes: minutesNow(tz) });
  const [now, setNow] = useState(read);
  useEffect(() => {
    const tick = () => setNow((p) => {
      const n = read();
      return n.date === p.date && n.minutes === p.minutes ? p : n;
    });
    tick();
    const t = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tz]);
  return now;
}
