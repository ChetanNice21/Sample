import { useTranslation } from "react-i18next";
import { Check, Undo2, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** D6: staff row. Big circle to mark delivered, a Not delivered button, and Undo for their own marks. */
export function StaffDeliveryCard({
  spot,
  name,
  items,
  chip,
  status,
  detail,
  reason,
  readOnly,
  onDeliver,
  onNotDelivered,
  onUndo,
  canUndo,
}: {
  spot: string;
  name: string;
  items: string;
  chip?: ReactNode;
  status: "pending" | "delivered" | "notDelivered";
  detail?: string;
  /** Shown in red above `detail` when not delivered: "Not delivered: Door locked". */
  reason?: string;
  /** The owner took the route over: the helper sees the row but cannot mark it. */
  readOnly?: boolean;
  onDeliver: () => void;
  onNotDelivered: () => void;
  onUndo: () => void;
  canUndo: boolean;
}) {
  const { t } = useTranslation("shared");
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-[14px] border-[1.5px] p-4",
        status === "pending" && "border-border bg-surface",
        status === "delivered" && "border-success bg-success-bg",
        status === "notDelivered" && "border-danger bg-danger-bg",
      )}
    >
      <div className="flex items-center gap-4">
        <span className="min-w-12 text-row font-bold">{spot}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-row font-semibold">{name}</p>
          <p className="text-caption text-muted-foreground">{items}</p>
          {chip}
        </div>
        {status === "pending" && readOnly ? (
          <span className="size-12 shrink-0 rounded-full border-2 border-border" aria-hidden />
        ) : status === "pending" ? (
          <button type="button" onClick={onDeliver} aria-label={t("staffCard.markDelivered", { name })} className="size-12 shrink-0 rounded-full border-2 border-muted-foreground outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2" />
        ) : (
          <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", status === "delivered" ? "bg-success text-success-bg" : "bg-danger text-danger-bg")}>
            {status === "delivered" ? <Check className="size-6" strokeWidth={3} aria-hidden /> : <X className="size-6" strokeWidth={3} aria-hidden />}
          </span>
        )}
      </div>
      {status === "pending" && !readOnly && (
        <Button variant="outline" className="self-end text-danger" onClick={onNotDelivered}><X aria-hidden /> {t("status.notDelivered")}</Button>
      )}
      {status !== "pending" && (
        <div className="flex flex-col gap-1">
          {reason && <p className="text-caption font-semibold text-danger">{reason}</p>}
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption text-muted-foreground">{detail}</p>
            {canUndo && !readOnly && <Button variant="outline" size="sm" onClick={onUndo}><Undo2 aria-hidden /> {t("actions.undo")}</Button>}
          </div>
        </div>
      )}
    </div>
  );
}
