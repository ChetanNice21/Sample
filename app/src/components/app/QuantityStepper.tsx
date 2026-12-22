import { useTranslation } from "react-i18next";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatQty } from "@doordelee/shared";

/** 48×48 − / value / + stepper. Value 24/700, unit muted. */
export function QuantityStepper({
  value,
  onChange,
  step = 0.5,
  min = 0,
  max = 99,
  unit,
  label,
  solidPlus,
  disabled,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
  /** Filled + button, as on the customer's tomorrow card. */
  solidPlus?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  const lbl = label ?? t("qty.quantity");
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 1000) / 1000)));
  const btn =
    "grid size-12 place-items-center rounded-[12px] border-[1.5px] border-border bg-surface text-foreground transition-colors hover:bg-surface2 disabled:opacity-45";
  return (
    <div role="group" aria-label={lbl} className={cn("inline-flex items-center gap-3", className)}>
      <button type="button" className={btn} onClick={() => set(value - step)} disabled={disabled || value <= min} aria-label={t("qty.decrease", { label: lbl })}>
        <Minus className="size-5" />
      </button>
      <output aria-live="polite" className="inline-flex min-w-14 items-baseline justify-center gap-1">
        <span data-num className="text-delta font-bold tabular-nums">{formatQty(value)}</span>
        {unit && <span className="text-caption font-semibold text-muted-foreground">{unit}</span>}
      </output>
      <button type="button" className={cn(btn, solidPlus && "border-primary bg-primary text-primary-foreground hover:bg-primary/90", !solidPlus && undefined)} onClick={() => set(value + step)} disabled={disabled || value >= max} aria-label={t("qty.increase", { label: lbl })}>
        <Plus className="size-5" />
      </button>
    </div>
  );
}
