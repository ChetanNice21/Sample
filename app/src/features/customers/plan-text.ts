import type { Item, PlanLine, Schedule, ScheduleKind } from "@doordelee/shared";
import i18n from "@/i18n";

type Items = (Item & { id: string })[];

/** Translation key for each schedule kind (the schedule values themselves are stored in English). */
export const SCHEDULE_KEY = {
  daily: "scheduleDaily",
  alternate: "scheduleAlternate",
  weekdays: "scheduleWeekdays",
  sundays: "scheduleSundays",
} as const satisfies Record<ScheduleKind, string>;

/** "Milk – Cow 1 L daily + Ghee 500 g". Item names and pack labels are the vendor's own text. */
export function describePlan(items: Items, lines: PlanLine[], schedule: Schedule): string {
  if (!lines.length) return i18n.t("customers:noDefaultOrder");
  const parts = lines.map((l) => {
    const it = items.find((x) => x.id === l.itemId);
    const pack = it?.packSizes.find((p) => p.id === l.packSizeId)?.label ?? "";
    return `${l.qty > 1 ? `${l.qty} × ` : ""}${it?.name ?? i18n.t("customers:item")} ${pack}`.trim();
  });
  return `${parts.join(" + ")} · ${i18n.t(`customers:${SCHEDULE_KEY[schedule.kind]}`).toLocaleLowerCase()}`;
}
