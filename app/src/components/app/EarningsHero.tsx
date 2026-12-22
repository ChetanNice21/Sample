import { useTranslation } from "react-i18next";
import { CheckCircle2 } from "lucide-react";
import { AmountText } from "./AmountText";

/** Dark green card: what was earned, with delivered, pending and skipped counts as three tiles (Dashboard). */
export function EarningsHero({
  label,
  paise,
  delivered,
  pending,
  skipped,
  note,
}: {
  label: string;
  paise: number;
  delivered: number;
  pending: number;
  skipped: number;
  note?: string;
}) {
  const { t } = useTranslation("shared");
  const tiles = [
    { n: delivered, label: t("status.delivered"), cls: "bg-success-bg text-success" },
    { n: pending, label: t("status.pending"), cls: "bg-surface2 text-muted-foreground" },
    { n: skipped, label: t("status.skipped"), cls: "bg-warn-bg text-warn" },
  ];
  return (
    <section aria-label={label} className="rounded-[20px] bg-hero p-4 text-on-hero">
      <h2 className="text-meta font-bold tracking-[0.08em] text-hero-muted uppercase">{label}</h2>
      <AmountText paise={paise} size="hero" className="my-1 block" />
      {note && <p className="flex items-center gap-1 text-meta text-hero-muted"><CheckCircle2 className="size-3.5" aria-hidden /> {note}</p>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className={`rounded-[14px] px-3 py-3 ${t.cls}`}>
            <p data-num className="font-display text-section font-bold tabular-nums">{t.n}</p>
            <p className="text-meta font-semibold">{t.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
