import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Large selectable card (Welcome "I deliver / I receive"). Behaves as a radio. */
export function ChoiceCard({
  icon: Icon,
  title,
  body,
  selected,
  onSelect,
  name,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  selected: boolean;
  onSelect: () => void;
  name: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-[132px] cursor-pointer flex-col gap-1 rounded-[14px] border-[1.5px] bg-surface p-4 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-ring has-focus-visible:outline-offset-2",
        selected ? "border-2 border-primary bg-primary-soft" : "border-border",
      )}
    >
      <input type="radio" name={name} checked={selected} onChange={onSelect} className="sr-only" />
      <Icon className={cn("mb-2 size-6", selected ? "text-primary" : "text-foreground")} aria-hidden />
      <span className="text-row font-bold">{title}</span>
      <span className="text-caption text-muted-foreground">{body}</span>
    </label>
  );
}
