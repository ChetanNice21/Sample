import { Check, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Dashed 1.5 px border, radius 16, 56 px success-bg circle with a 28 px icon. */
export function EmptyState({
  title,
  body,
  icon: Icon = Check,
  action,
  className,
}: {
  title: string;
  body?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-border px-6 py-8 text-center",
        className,
      )}
    >
      <span className="mb-1 grid size-14 place-items-center rounded-full bg-primary-soft text-primary">
        <Icon className="size-7" strokeWidth={2.5} aria-hidden />
      </span>
      <h3 className="font-display text-section">{title}</h3>
      {body && <p className="text-caption text-muted-foreground">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
