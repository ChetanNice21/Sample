import { useTranslation } from "react-i18next";
import { Check, RefreshCw, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export type SyncState = { kind: "synced" } | { kind: "syncing"; pending?: number } | { kind: "offline"; pending: number };

/** "All synced" / "N changes waiting to sync" / "Offline · N changes waiting to sync". Live state comes from useSyncState (Step 5). */
export function SyncIndicator({ state, className }: { state: SyncState; className?: string }) {
  const { t } = useTranslation("shared");
  const v =
    state.kind === "synced"
      ? { cls: "text-success", Icon: Check, text: t("sync.synced"), stroke: 3 }
      : state.kind === "syncing"
        ? { cls: "text-muted-foreground", Icon: RefreshCw, text: state.pending ? t("sync.waiting", { count: state.pending }) : t("sync.syncing"), stroke: 2 }
        : {
            cls: "text-warn",
            Icon: WifiOff,
            text: state.pending ? t("sync.offlineWaiting", { count: state.pending }) : t("sync.offline"),
            stroke: 2,
          };
  return (
    <span role="status" className={cn("inline-flex items-center gap-1.5 text-meta font-semibold", v.cls, className)}>
      <v.Icon className={cn("size-4", state.kind === "syncing" && "animate-spin")} strokeWidth={v.stroke} aria-hidden />
      {v.text}
    </span>
  );
}
