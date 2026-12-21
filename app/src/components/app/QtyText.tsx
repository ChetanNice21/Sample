import { formatQty } from "@doordelee/shared";
import { cn } from "@/lib/utils";

/** "1.5 L": 22/700 value with a 14/600 muted unit. */
export function QtyText({ qty, unit, className }: { qty: number; unit: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-1 whitespace-nowrap", className)}>
      <span data-num className="text-qty font-bold tabular-nums">
        {formatQty(qty)}
      </span>
      <span className="text-caption font-semibold text-muted-foreground">{unit}</span>
    </span>
  );
}

