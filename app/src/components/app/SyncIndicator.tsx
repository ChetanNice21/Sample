import { Check, RefreshCw, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

export type SyncState = { kind: "synced" } | { kind: "syncing" } | { kind: "offline"; pending: number };

/** "All synced" / "Syncing…" / "Offline · N saved on phone". Live state comes from useSyncState (Step 5). */
export function SyncIndicator({ state, className }: { state: SyncState; className?: string }) {
  const v =
    state.kind === "synced"
      ? { cls: "text-success", Icon: Check, text: "All synced", stroke: 3 }
      : state.kind === "syncing"
        ? { cls: "text-muted-foreground", Icon: RefreshCw, text: "Syncing…", stroke: 2 }
        : {
            cls: "text-warn",
            Icon: WifiOff,
            text: state.pending ? `Offline · ${state.pending} saved on phone` : "Offline",
            stroke: 2,
          };
  return (
    <span role="status" className={cn("inline-flex items-center gap-1.5 text-meta font-semibold", v.cls, className)}>
      <v.Icon className={cn("size-4", state.kind === "syncing" && "animate-spin")} strokeWidth={v.stroke} aria-hidden />
      {v.text}
    </span>
  );
}
