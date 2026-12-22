import { useTranslation } from "react-i18next";
import { ChevronUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Collapsible group of delivery rows: 56 px header with name, progress bar, "8 / 18" and chevron. */
export function SocietySection({
  name,
  done,
  total,
  defaultOpen = true,
  menu,
  children,
  className,
}: {
  name: string;
  done: number;
  total: number;
  defaultOpen?: boolean;
  /** Slot for the ⋯ menu (mark all, etc.). */
  menu?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  const [open, setOpen] = useState(defaultOpen);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <section className={cn("-mx-4 -mb-4 overflow-hidden border-y border-border bg-surface md:mx-0 md:mb-0 md:rounded-[14px] md:border", className)}>
      <div className="flex min-h-14 items-center gap-2 border-b border-border bg-background px-4 py-3 max-md:border-b-0">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-0 flex-1 items-center gap-4 text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="truncate font-display text-group">{name}</span>
            <span
              role="progressbar"
              aria-valuenow={done}
              aria-valuemax={total}
              aria-label={t("societyProgress", { name })}
              className="h-[5px] overflow-hidden rounded-[9px] bg-surface2"
            >
              <span className="block h-full rounded-[9px] bg-primary transition-[width]" style={{ width: `${pct}%` }} />
            </span>
          </span>
          <span data-num className="text-label font-bold text-muted-foreground tabular-nums">
            <span className="text-foreground">{done}</span> / {total}
          </span>
          <ChevronUp className={cn("size-[22px] transition-transform", !open && "rotate-180")} aria-hidden />
        </button>
        {menu}
      </div>
      {open && <div>{children}</div>}
    </section>
  );
}
