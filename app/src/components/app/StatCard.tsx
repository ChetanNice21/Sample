import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Flat card with a caption label, a big value and an optional delta or footnote. */
export function StatCard({
  label,
  value,
  foot,
  className,
}: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-[14px] border border-border bg-surface p-4", className)}>
      <span className="text-caption text-muted-foreground">{label}</span>
      <span data-num className="text-amount font-bold tabular-nums">{value}</span>
      {foot && <span className="text-meta text-muted-foreground">{foot}</span>}
    </div>
  );
}
