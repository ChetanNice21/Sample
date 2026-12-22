import { useTranslation } from "react-i18next";
import { formatQty } from "@doordelee/shared";

/** Horizontal bars, one per item: name and quantity on top, a bar scaled to the largest below. */
export function ItemBars({ items }: { items: { name: string; qty: number; unit: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.qty));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={`${i.name}|${i.unit}`}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body font-semibold">{i.name}</span>
            <span data-num className="text-body font-bold tabular-nums">{formatQty(i.qty)} {i.unit}</span>
          </div>
          <div className="mt-1 h-3 rounded-full bg-surface2" role="presentation">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, (i.qty / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars for earnings per day; the last one (today) is solid, the others are tinted. */
export function DayBars({ days }: { days: { key: string; label: string; value: number; title: string }[] }) {
  const { t } = useTranslation("shared");
  const max = Math.max(1, ...days.map((d) => d.value));
  return (
    <div className="flex h-40 items-end gap-2" role="img" aria-label={t("earningsPerDay", { list: days.map((d) => `${d.label} ${d.title}`).join(", ") })}>
      {days.map((d, i) => (
        <div key={d.key} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5 text-center">
          <div
            className={`w-full rounded-t-[8px] ${i === days.length - 1 ? "bg-primary" : "bg-primary/35"}`}
            style={{ height: `${d.value ? Math.max(4, (d.value / max) * 100) : 2}%`, minHeight: 3 }}
            title={d.title}
          />
          <span className={`truncate text-meta ${i === days.length - 1 ? "font-bold text-foreground" : "text-muted-foreground"}`}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}
