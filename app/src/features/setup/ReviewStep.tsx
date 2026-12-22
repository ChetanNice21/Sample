import { formatMinutes } from "@doordelee/shared";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StepCard } from "./WizardLayout";
import { CustomerCodeCard } from "./CustomerCodeCard";
import { describeDays } from "./days";
import type { StepProps } from "./steps";

export default function ReviewStep({ data, patch, go, register }: StepProps) {
  const { t } = useTranslation("setup");
  useEffect(() => register(() => true));
  const { business: b, items, areas } = data;
  const societies = areas.filter((a) => a.kind === "society");
  const houses = areas.length - societies.length;
  const wings = societies.reduce((n, a) => n + a.wings.length, 0);
  const packs = items.reduce((n, i) => n + i.packSizes.length, 0);
  const d = b.delivery;
  const rows: { title: string; step: number; text: string; empty?: boolean }[] = [
    { title: t("stepBusiness"), step: 1, text: [b.name === "My business" ? "" : b.name, b.upiId].filter(Boolean).join(" · "), empty: b.name === "My business" && !b.upiId },
    { title: t("stepItems"), step: 2, text: items.length ? `${items.map((i) => i.name).filter(Boolean).join(", ")} · ${t("packSizes", { count: packs })}` : "", empty: !items.length },
    {
      title: t("stepAreas"),
      step: 3,
      text: [societies.length && t("societies", { count: societies.length }), houses && t("houseAreas", { count: houses }), wings && t("wings", { count: wings })].filter(Boolean).join(" · "),
      empty: !areas.length,
    },
    {
      title: t("stepDelivery"),
      step: 4,
      text: `${describeDays(d.days)} · ${t("timeRange", { from: formatMinutes(d.shifts.morning.fromMin), to: formatMinutes(d.shifts.morning.toMin) })} · ${t("cutoffWord", { time: formatMinutes(d.cutoffMin) })}`,
    },
    { title: t("stepCustomers"), step: 5, text: t("addedCount", { count: data.customerCount }) },
    { title: t("stepStaff"), step: 6, text: b.staffInvites.length ? t("invitedCount", { count: b.staffInvites.length }) : "", empty: !b.staffInvites.length },
  ];
  return (
    <div className="flex flex-col gap-4">
      <StepCard className="gap-0 py-1">
        {rows.map((r) => (
          <div key={r.title} className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-b-0">
            <div className="min-w-0">
              <p className="text-row font-bold">{r.title}</p>
              <p className="text-caption text-muted-foreground">{r.empty ? t("skippedForNow") : r.text}</p>
            </div>
            <button type="button" onClick={() => go(r.step)} className="text-label font-bold text-primary underline underline-offset-2" aria-label={t("editTitle", { title: r.title })}>
              {t("edit")}
            </button>
          </div>
        ))}
      </StepCard>
      <CustomerCodeCard data={data} patch={patch} title={t("shareCodeTitle")} />
    </div>
  );
}
