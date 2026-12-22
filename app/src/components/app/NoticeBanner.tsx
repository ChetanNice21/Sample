import { AlertTriangle, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A full-width notice: warn (amber, triangle) or info (neutral). Optional action on the right. */
export function NoticeBanner({ tone = "warn", children, action, className }: { tone?: "warn" | "info"; children: ReactNode; action?: ReactNode; className?: string }) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-[14px] px-4 py-3",
        tone === "warn" ? "bg-warn-bg text-warn" : "border border-border bg-surface text-foreground",
        className,
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <p className="min-w-[60%] flex-1 text-label font-semibold">{children}</p>
      {action}
    </div>
  );
}
