import { useTranslation } from "react-i18next";
/** "Join code" card with the six digits shown as 3 + 3. */
export function CodeCard({ code, label }: { code: string; label?: string }) {
  const { t } = useTranslation("shared");
  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
      <span className="text-row font-bold">{label ?? t("joinCode")}</span>
      <span data-num className="font-sans text-amount-hero font-bold tracking-[0.12em] tabular-nums" aria-label={code.split("").join(" ")}>
        {code.slice(0, 3)}&nbsp;{code.slice(3)}
      </span>
    </div>
  );
}
