import { cn } from "@/lib/utils";

/** On/off switch: 52×32 track, 26 px knob. Primary when on. */
export function Toggle({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-8 w-[52px] shrink-0 rounded-full transition-colors after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
        checked ? "bg-primary" : "bg-muted-foreground",
        className,
      )}
    >
      <span className={cn("absolute top-[3px] size-[26px] rounded-full bg-white transition-[left]", checked ? "left-[23px]" : "left-[3px]")} />
    </button>
  );
}
