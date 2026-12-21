import { formatPaise, type Paise } from "@doordelee/shared";
import { cn } from "@/lib/utils";

const SIZE = {
  hero: "text-amount-hero",
  amount: "text-amount",
  delta: "text-delta",
  inline: "",
} as const;

const TONE = { default: "", due: "text-danger", credit: "text-success", muted: "text-muted-foreground" } as const;

/** Rupee amount from integer paise, Indian grouping, tabular numerals. */
export function AmountText({
  paise,
  size = "inline",
  tone = "default",
  sign,
  className,
}: {
  paise: Paise;
  size?: keyof typeof SIZE;
  tone?: keyof typeof TONE;
  sign?: boolean;
  className?: string;
}) {
  return (
    <span data-num className={cn("font-bold tabular-nums", SIZE[size], TONE[tone], className)}>
      {formatPaise(paise, { sign })}
    </span>
  );
}
