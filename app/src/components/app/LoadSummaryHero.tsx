import { useTranslation } from "react-i18next";
import { formatQty } from "@doordelee/shared";
import { MapPin } from "lucide-react";

/** Dark hero: "Load the van" item totals, big delivered count, pending in accent, progress bar. Without done/total/pending: the helper's load-only columns. */
export function LoadSummaryHero({
  title,
  route,
  items,
  done,
  total,
  pending,
  className,
}: {
  title?: string;
  route?: string;
  items: { name: string; qty: number; unit: string }[];
  /** Left out on the helper's screen (D6 / ST_d): load only, in columns. */
  done?: number;
  total?: number;
  pending?: number;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  title = title ?? t("load.title");
  if (done == null || total == null || pending == null) {
    return (
      <section aria-label={title} className={`rounded-[20px] bg-hero px-5 py-4 text-on-hero ${className ?? ""}`}>
        <h2 className="text-meta font-bold tracking-[0.08em] text-hero-muted uppercase">{title}</h2>
        {items.length === 0 ? (
          <p className="mt-2 text-caption text-hero-muted">{t("load.nothing")}</p>
        ) : (
          <dl className="mt-2 flex flex-wrap gap-y-3">
            {items.map((i) => (
              <div key={`${i.name}${i.unit}`} className="border-l border-white/20 px-4 first:border-l-0 first:pl-0 last:pr-0">
                <dd className="flex items-baseline gap-1">
                  <span data-num className="font-display text-amount-hero tabular-nums">{formatQty(i.qty)}</span>
                  <span className="text-row font-bold">{i.unit}</span>
                </dd>
                <dt className="text-caption text-hero-muted">{i.name}</dt>
              </div>
            ))}
          </dl>
        )}
      </section>
    );
  }
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <section aria-label={title} className={`rounded-[20px] bg-hero px-5 pt-4 pb-5 text-on-hero max-md:rounded-b-[28px] ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-meta font-bold tracking-[0.08em] text-hero-muted uppercase">{title}</h2>
        {route && (
          <span className="inline-flex items-center gap-1 text-meta font-semibold text-hero-muted">
            <MapPin className="size-3.5" aria-hidden /> {route}
          </span>
        )}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {items.length === 0 && <p className="text-caption text-hero-muted">{t("load.nothing")}</p>}
        {items.map((i) => (
          <div key={`${i.name}${i.unit}`}>
            <dt className="text-label font-semibold text-hero-muted">{i.name}</dt>
            <dd className="flex items-baseline gap-1">
              <span data-num className="font-display text-amount-hero tabular-nums">{formatQty(i.qty)}</span>
              <span className="text-caption font-semibold text-hero-muted">{i.unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-end justify-between gap-3">
        <p>
          <span data-num className="font-display text-[44px] leading-none tabular-nums">{done}</span>
          <span className="ml-2 text-body text-hero-muted">{t("load.ofDelivered", { total })}</span>
        </p>
        <p className="text-right">
          <span data-num className="block font-display text-delta text-amber tabular-nums">{pending}</span>
          <span className="text-meta font-semibold text-hero-muted">{t("load.pending")}</span>
        </p>
      </div>
      <div role="progressbar" aria-valuenow={done} aria-valuemax={total} aria-label={t("status.delivered")} className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-amber transition-[width]" style={{ width: `${pct}%` }} />
      </div>
    </section>
  );
}
