import { useTranslation } from "react-i18next";
import { Check, CircleMinus, CircleX, Clock } from "lucide-react";
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from "motion/react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { QtyText } from "./QtyText";
import type { StatusTone } from "./status";

export type DeliveryCardStatus = "pending" | "delivered" | "notDelivered" | "changed" | "skipped";

const REVEAL = 84;
const LONG_PRESS_MS = 500;

const CIRCLE: Record<Exclude<DeliveryCardStatus, "delivered">, StatusTone> = {
  pending: "pending",
  changed: "warn",
  skipped: "warn",
  notDelivered: "danger",
};
const ICON = { pending: Clock, changed: CircleMinus, skipped: CircleMinus, notDelivered: CircleX, delivered: Check } as const;
const CIRCLE_CLS: Record<StatusTone, string> = {
  pending: "bg-pending-bg text-pending",
  warn: "bg-warn-bg text-warn",
  danger: "bg-danger-bg text-danger",
  success: "bg-success-bg text-success",
};

/**
 * One delivery row (64 high, 10×16). Tap = primary action, swipe left reveals the 84 px
 * "Not delivered" strip, long-press opens the exception sheet. Keyboard: Enter/Space = tap, ArrowLeft opens the strip
 * and focuses it (ArrowRight or Escape closes it), Shift+F10 or the context-menu key = long-press.
 */
export function DeliveryCard({
  name,
  meta,
  qty,
  unit,
  status,
  chip,
  onTap,
  onNotDelivered,
  onLongPress,
  revealed: revealedProp,
  className,
}: {
  name: string;
  meta: ReactNode;
  qty: number;
  unit: string;
  status: DeliveryCardStatus;
  chip?: ReactNode;
  onTap?: () => void;
  onNotDelivered?: () => void;
  onLongPress?: () => void;
  /** Force the swipe strip open (design-system preview). */
  revealed?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  const x = useMotionValue(revealedProp ? -REVEAL : 0);
  const [open, setOpen] = useState(!!revealedProp);
  const timer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const strip = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();

  const settle = (to: number) => {
    setOpen(to !== 0);
    if (reduceMotion) x.set(to);
    else animate(x, to, { type: "spring", stiffness: 500, damping: 40 });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (onLongPress && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) {
      e.preventDefault();
      onLongPress();
    } else if (onNotDelivered && e.key === "ArrowLeft" && !open) {
      e.preventDefault();
      settle(-REVEAL);
      window.setTimeout(() => strip.current?.focus(), 0);
    } else if (open && (e.key === "ArrowRight" || e.key === "Escape")) {
      e.preventDefault();
      settle(0);
      row.current?.focus();
    }
  };
  const onDragEnd = (_: unknown, info: PanInfo) => settle(info.offset.x < -REVEAL / 2 ? -REVEAL : 0);
  const startPress = () => {
    longPressed.current = false;
    if (!onLongPress) return;
    timer.current = window.setTimeout(() => {
      longPressed.current = true;
      onLongPress();
    }, LONG_PRESS_MS);
  };
  const endPress = () => timer.current && window.clearTimeout(timer.current);

  const Icon = ICON[status];

  return (
    <div className={cn("relative overflow-hidden border-b border-border bg-surface last:border-b-0", className)}>
      {onNotDelivered && (
        <button
          ref={strip}
          type="button"
          tabIndex={open ? 0 : -1}
          onKeyDown={onKeyDown}
          onClick={() => {
            settle(0);
            onNotDelivered();
          }}
          className="absolute inset-y-0 right-0 flex w-[84px] flex-col items-center justify-center gap-1 bg-danger-solid text-meta font-bold text-on-danger"
        >
          <CircleX className="size-6" strokeWidth={2.5} aria-hidden />
          {t("status.notDelivered")}
        </button>
      )}
      <motion.button
        ref={row}
        type="button"
        style={{ x }}
        onKeyDown={onKeyDown}
        aria-keyshortcuts={[onNotDelivered ? "ArrowLeft" : "", onLongPress ? "Shift+F10" : ""].filter(Boolean).join(" ") || undefined}
        drag={onNotDelivered ? "x" : false}
        dragConstraints={{ left: -REVEAL, right: 0 }}
        dragElastic={0.05}
        dragDirectionLock
        onDragStart={endPress}
        onDragEnd={onDragEnd}
        onPointerDown={startPress}
        onPointerUp={endPress}
        onPointerLeave={endPress}
        onContextMenu={(e) => onLongPress && e.preventDefault()}
        onClick={() => {
          if (longPressed.current) return;
          if (open) return settle(0);
          onTap?.();
        }}
        className="relative flex min-h-16 w-full items-center gap-3 bg-surface px-4 py-2.5 text-left transition-colors active:bg-surface2 focus-visible:-outline-offset-3"
      >
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full",
            status === "delivered" ? "bg-primary text-primary-foreground" : CIRCLE_CLS[CIRCLE[status]],
          )}
        >
          <Icon className="size-5" strokeWidth={2.5} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-row font-semibold">{name}</span>
          <span className="truncate text-caption text-muted-foreground">{meta}</span>
          {chip && <span className="mt-0.5">{chip}</span>}
        </span>
        <QtyText qty={qty} unit={unit} />
      </motion.button>
    </div>
  );
}
