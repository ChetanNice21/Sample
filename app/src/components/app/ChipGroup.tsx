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
  /** Narrower padding (same 44 px height). */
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
        "inline-flex items-center gap-1.5 rounded-full border-[1.5px] text-label font-semibold transition-colors outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:opacity-45",
        small ? "h-11 px-3" : "h-11 px-4", // 44 px tall either way (touch target); small is only narrower
        dashed
          ? "border-dashed border-primary text-primary"
          : selected
            ? solid
              ? "border-primary bg-primary font-bold text-primary-foreground"
              : "border-2 border-primary bg-primary-soft font-bold text-primary"
            : "border-input bg-surface text-foreground",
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
