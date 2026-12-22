import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Pill chip, 44 high. Selected = success-bg fill and a primary 2 px border (solid: filled primary). `dashed` is the "+ Add" chip. */
export function Chip({
  selected,
  dashed,
  onClick,
  children,
  disabled,
  ariaLabel,
  small,
  solid,
}: {
  selected?: boolean;
  dashed?: boolean;
  onClick?: () => void;
  children: ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  small?: boolean;
  /** Selected = solid primary fill (the Today filter pills). */
  solid?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={dashed ? undefined : !!selected}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-4 text-label font-semibold transition-colors outline-none focus-visible:outline-3 focus-visible:outline-success-bg disabled:opacity-45",
        small ? "h-10" : "h-11",
        dashed
          ? "border-dashed border-primary text-primary"
          : selected
            ? solid
              ? "border-primary bg-primary font-bold text-primary-foreground"
              : "border-2 border-primary bg-success-bg font-bold text-primary"
            : "border-border bg-surface text-foreground",
      )}
    >
      {dashed && <Plus className="size-4" strokeWidth={2.5} aria-hidden />}
      {children}
    </button>
  );
}

export function ChipGroup({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {children}
    </div>
  );
}
