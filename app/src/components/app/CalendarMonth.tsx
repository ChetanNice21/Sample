import { useTranslation } from "react-i18next";
import { addMonths, getISODay, getDaysInMonth, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { Check, ChevronLeft, ChevronRight, Minus, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type DayState = "delivered" | "skipped" | "notDelivered" | "none";

const LOOK: Record<Exclude<DayState, "none">, { cls: string; Icon: typeof Check; label: "delivered" | "skipped" | "notDelivered" }> = {
  delivered: { cls: "border-transparent bg-success-bg text-success", Icon: Check, label: "delivered" },
  skipped: { cls: "border-transparent bg-warn-bg text-warn", Icon: Minus, label: "skipped" },
  notDelivered: { cls: "border-transparent bg-danger-bg text-danger", Icon: X, label: "notDelivered" },
};

/** Month grid, Monday first. Colour is always paired with an icon; the selected day gets a heavy outline. */
export function CalendarMonth({
  month,
  states,
  selected,
  onSelect,
  onMonth,
  canNext = true,
  className,
}: {
  month: string; // YYYY-MM
  states: Record<string, DayState>;
  selected: string | null;
  onSelect: (day: string) => void;
  onMonth: (month: string) => void;
  canNext?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  const first = parseISO(`${month}-01`);
  const blanks = getISODay(first) - 1;
  const days = Array.from({ length: getDaysInMonth(first) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const step = "grid size-11 place-items-center rounded-[12px] border-[1.5px] border-border bg-surface disabled:opacity-45";
  return (
    <div className={cn("rounded-[14px] border border-border bg-surface p-4", className)}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-section">{format(first, "MMMM yyyy")}</h2>
        <div className="flex gap-2">
          <button type="button" className={step} aria-label={t("calendar.prev")} onClick={() => onMonth(format(addMonths(first, -1), "yyyy-MM"))}>
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" className={step} aria-label={t("calendar.next")} disabled={!canNext} onClick={() => onMonth(format(addMonths(first, 1), "yyyy-MM"))}>
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {Array.from({ length: 7 }, (_, i) => format(new Date(2024, 0, 1 + i), "EEEEE")).map((d, i) => (
          <span key={i} className="pb-1 text-meta font-semibold text-muted-foreground" aria-hidden>{d}</span>
        ))}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {days.map((day) => {
          const st = states[day] ?? "none";
          const look = st === "none" ? null : LOOK[st];
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelect(day)}
              aria-pressed={selected === day}
              aria-label={look ? t("calendar.dayState", { date: format(parseISO(day), "d MMMM"), state: t(`status.${look.label}`) }) : t("calendar.day", { date: format(parseISO(day), "d MMMM") })}
              className={cn(
                "flex aspect-square min-h-11 flex-col items-center justify-center rounded-[10px] border-[1.5px] text-label font-bold tabular-nums outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
                look ? look.cls : "border-border bg-surface text-muted-foreground",
                selected === day && "border-2 border-foreground",
              )}
            >
              {Number(day.slice(8))}
              {look && <look.Icon className="size-3" strokeWidth={3} aria-hidden />}
            </button>
          );
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-caption" aria-label={t("calendar.legend")}>
        {(Object.keys(LOOK) as (keyof typeof LOOK)[]).map((k) => {
          const L = LOOK[k];
          return (
            <li key={k} className="flex items-center gap-1.5">
              <span className={cn("grid size-5 place-items-center rounded-[6px]", L.cls)}><L.Icon className="size-3" strokeWidth={3} aria-hidden /></span>
              {t(`status.${L.label}`)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
