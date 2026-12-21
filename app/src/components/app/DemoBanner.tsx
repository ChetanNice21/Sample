import { FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown on every owner screen of the sample business so nobody mistakes it for real data. */
export function DemoBanner({ onDelete, busy }: { onDelete: () => void; busy?: boolean }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-warn-bg px-4 py-3 text-warn">
      <FlaskConical className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 text-label font-semibold">Sample data. Nothing here is real and it is left out of totals and backups.</p>
      <Button size="sm" variant="outline" onClick={onDelete} disabled={busy}>
        {busy ? "Deleting…" : "Delete sample data"}
      </Button>
    </div>
  );
}
