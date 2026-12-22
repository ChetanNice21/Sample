import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One backup in the list: when, a kind tag, what it holds, and Preview. */
export function BackupRow({ when, tag, summary, onPreview, selected, busy }: { when: string; tag: string; summary: string; onPreview: () => void; selected?: boolean; busy?: boolean }) {
  const { t } = useTranslation("shared");
  return (
    <li className={cn("flex items-center gap-3 py-3", selected && "rounded-[12px] bg-surface2 px-2")}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-row font-semibold">{when}</span>
          <span className="rounded-full bg-pending-bg px-2 py-0.5 text-meta font-semibold text-pending">{tag}</span>
        </p>
        <p className="text-caption text-muted-foreground">{summary}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onPreview} disabled={busy}>
        {busy ? t("actions.opening") : t("actions.preview")}
      </Button>
    </li>
  );
}
