import i18n from "@/i18n";

export const DAYS = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ n }));
type DayN = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** Day names in the screen language (call at render time). */
export const dayName = (n: number) => i18n.t(`setup:dayName${n as DayN}`);
export const dayShort = (n: number) => i18n.t(`setup:dayShort${n as DayN}`);
export const dayLetter = (n: number) => i18n.t(`setup:dayLetter${n as DayN}`);

/** "Every day", "Every day except Sunday", "Mon to Sat" or a list. */
export function describeDays(days: number[]): string {
  const sorted = [...days].sort();
  if (sorted.length === 7) return i18n.t("setup:everyDay");
  if (sorted.length === 6) return i18n.t("setup:everyDayExcept", { day: dayName(DAYS.find((d) => !sorted.includes(d.n))!.n) });
  if (!sorted.length) return i18n.t("setup:noDays");
  const contiguous = sorted.every((d, i) => i === 0 || d === sorted[i - 1]! + 1);
  return contiguous && sorted.length > 2 ? i18n.t("setup:timeRange", { from: dayShort(sorted[0]!), to: dayShort(sorted.at(-1)!) }) : sorted.map(dayShort).join(", ");
}
