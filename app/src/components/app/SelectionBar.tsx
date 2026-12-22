import { useTranslation } from "react-i18next";
import { Check, CircleX } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Dark multi-select bar of the desktop table: "3 selected  [Mark delivered] [Not delivered]". */
export function SelectionBar({ count, onDelivered, onNotDelivered, onClear }: { count: number; onDelivered: () => void; onNotDelivered: () => void; onClear: () => void }) {
  const { t } = useTranslation("shared");
  return (
    <div role="region" aria-label={t("selection.region")} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-hero px-4 py-3 text-on-hero">
      <span className="text-row font-bold">{t("selection.count", { count })}</span>
      <div className="flex gap-2">
        <Button className="bg-on-hero text-hero hover:bg-on-hero/90" onClick={onDelivered}><Check aria-hidden /> {t("selection.markDelivered")}</Button>
        <Button variant="outline" className="border-on-hero/60 text-on-hero hover:bg-white/10" onClick={onNotDelivered}><CircleX aria-hidden /> {t("status.notDelivered")}</Button>
        <Button variant="ghost" className="text-on-hero hover:bg-white/10" onClick={onClear}>{t("actions.clear")}</Button>
      </div>
    </div>
  );
}
