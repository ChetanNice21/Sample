import { useTranslation } from "react-i18next";
import { brand } from "@/config/brand";

/** The message as the customer will see it: green header with the customer's name, then a bubble. */
export function WhatsAppPreview({ to, text }: { to: string; text: string }) {
  const { t } = useTranslation("shared");
  return (
    <section aria-label={t("whatsapp.preview")} className="overflow-hidden rounded-[20px]">
      <div className="flex items-center gap-3 bg-hero px-4 py-3 text-on-hero">
        <span className="grid size-10 place-items-center rounded-[12px] bg-surface text-label font-bold text-primary" aria-hidden>{brand.name[0]}</span>
        <div className="min-w-0">
          <p className="truncate text-label font-bold">{to}</p>
          <p className="text-meta text-hero-muted">{t("whatsapp.preview")}</p>
        </div>
      </div>
      <div className="bg-surface2 p-3">
        <pre className="rounded-[14px] border border-border bg-success-bg p-4 font-sans text-body leading-[1.45] whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground">{text}</pre>
      </div>
    </section>
  );
}
