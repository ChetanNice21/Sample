import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { QuantityStepper } from "./QuantityStepper";
import { Toggle } from "./Toggle";
import { cn } from "@/lib/utils";

export type TomorrowLine = { id: string; name: string; usual: string; qty: number; step: number; unit: string };

/**
 * The customer's next changeable day: a stepper per item and a skip switch, until the cutoff.
 * After the cutoff it is read-only and says who to call.
 */
export function TomorrowCard({
  title,
  until,
  lines,
  onQty,
  skip,
  onSkip,
  skipLabel,
  locked,
  lockedNote,
  note,
  className,
}: {
  title: string;
  until: string;
  lines: TomorrowLine[];
  onQty: (id: string, qty: number) => void;
  skip: boolean;
  onSkip: (v: boolean) => void;
  skipLabel: string;
  locked?: boolean;
  lockedNote?: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  return (
    <section aria-label={title} className={cn("flex flex-col gap-3 rounded-[14px] border bg-surface p-4", locked ? "border-border" : "border-2 border-primary", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-section">{title}</h2>
        <span className="flex items-center gap-1 text-meta font-semibold text-muted-foreground">
          {locked && <Lock className="size-3.5" aria-hidden />}
          {until}
        </span>
      </div>
      {lines.map((l) => (
        <div key={l.id} className={cn("flex items-center justify-between gap-3", skip && "opacity-50")}>
          <div className="min-w-0">
            <p className="truncate text-row font-semibold">{l.name}</p>
            <p className="text-caption text-muted-foreground">{t("tomorrow.usual", { usual: l.usual })}</p>
          </div>
          <QuantityStepper value={l.qty} onChange={(v) => onQty(l.id, v)} step={l.step} unit={l.unit} label={l.name} solidPlus disabled={locked || skip} max={l.step * 20} />
        </div>
      ))}
      <label className="flex min-h-14 items-center justify-between gap-3 rounded-[12px] border-[1.5px] border-border px-3.5">
        <span className="text-label font-semibold">{skipLabel}</span>
        <Toggle checked={skip} onChange={locked ? () => {} : onSkip} label={skipLabel} className={locked ? "pointer-events-none opacity-45" : undefined} />
      </label>
      {locked ? <p className="text-caption text-muted-foreground">{lockedNote}</p> : note && <p className="text-caption text-muted-foreground">{note}</p>}
    </section>
  );
}
