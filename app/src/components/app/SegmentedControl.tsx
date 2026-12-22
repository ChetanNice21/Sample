import { cn } from "@/lib/utils";

/** Two or three options in a surface2 track; the selected one is a raised white pill. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex gap-1 rounded-[12px] border border-border bg-surface2 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-11 flex-1 rounded-[9px] py-1 leading-tight px-3 text-label font-semibold outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
            value === o.value ? "border border-border bg-surface font-bold text-foreground" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
