import { useTranslation } from "react-i18next";
import { Check, CircleMinus, CircleX, Clock, type LucideIcon } from "lucide-react";
import { STATUS, type StatusName, type StatusTone } from "./status";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONE: Record<StatusTone, { cls: string; icon: LucideIcon }> = {
  success: { cls: "bg-success-bg text-success", icon: Check },
  warn: { cls: "bg-warn-bg text-warn", icon: CircleMinus },
  danger: { cls: "bg-danger-bg text-danger", icon: CircleX },
  pending: { cls: "bg-pending-bg text-pending", icon: Clock },
};

type Props = { className?: string } & (
  | { status: StatusName; children?: ReactNode; tone?: never }
  | { tone: StatusTone; children: ReactNode; status?: never }
);

export function StatusChip({ status, tone, children, className }: Props) {
  const { t: tr } = useTranslation("shared");
  const t = status ? STATUS[status].tone : tone!;
  const Icon = TONE[t].icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full py-1 pr-2.5 pl-2 text-meta font-semibold whitespace-nowrap",
        TONE[t].cls,
        className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.5} aria-hidden />
      {children ?? (status ? tr(`status.${status}`) : null)}
    </span>
  );
}
