import { ChevronRight } from "lucide-react";
import { Link } from "react-router";

/** A "Needs your attention" row: amber count badge, text, chevron. */
export function AttentionRow({ count, to, children }: { count: number; to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="flex min-h-12 items-center gap-3 border-t border-border py-2 first:border-t-0">
      <span data-num className="grid size-8 shrink-0 place-items-center rounded-full bg-warn-bg text-label font-bold text-warn">{count}</span>
      <span className="min-w-0 flex-1 text-body">{children}</span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
