import { formatMinutes } from "@doordelee/shared";
import { useEffect } from "react";
import { StepCard } from "./WizardLayout";
import { CustomerCodeCard } from "./CustomerCodeCard";
import { describeDays } from "./days";
import type { StepProps } from "./steps";

export default function ReviewStep({ data, patch, go, register }: StepProps) {
  useEffect(() => register(() => true));
  const { business: b, items, areas } = data;
  const societies = areas.filter((a) => a.kind === "society");
  const houses = areas.length - societies.length;
  const wings = societies.reduce((n, a) => n + a.wings.length, 0);
  const packs = items.reduce((n, i) => n + i.packSizes.length, 0);
  const d = b.delivery;
  const rows: { title: string; step: number; text: string; empty?: boolean }[] = [
    { title: "Business", step: 1, text: [b.name === "My business" ? "" : b.name, b.upiId].filter(Boolean).join(" · "), empty: b.name === "My business" && !b.upiId },
    { title: "Items and rates", step: 2, text: items.length ? `${items.map((i) => i.name).filter(Boolean).join(", ")} · ${packs} pack size${packs === 1 ? "" : "s"}` : "", empty: !items.length },
    {
      title: "Areas",
      step: 3,
      text: [societies.length && `${societies.length} societ${societies.length === 1 ? "y" : "ies"}`, houses && `${houses} house area${houses === 1 ? "" : "s"}`, wings && `${wings} wing${wings === 1 ? "" : "s"}`].filter(Boolean).join(" · "),
      empty: !areas.length,
    },
    {
      title: "Delivery",
      step: 4,
      text: `${describeDays(d.days)} · ${formatMinutes(d.shifts.morning.fromMin)} to ${formatMinutes(d.shifts.morning.toMin)} · cutoff ${formatMinutes(d.cutoffMin)}`,
    },
    { title: "Customers", step: 5, text: `${data.customerCount} added` },
    { title: "Staff", step: 6, text: b.staffInvites.length ? `${b.staffInvites.length} invited` : "", empty: !b.staffInvites.length },
  ];
  return (
    <div className="flex flex-col gap-4">
      <StepCard className="gap-0 py-1">
        {rows.map((r) => (
          <div key={r.title} className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-b-0">
            <div className="min-w-0">
              <p className="text-row font-bold">{r.title}</p>
              <p className="text-caption text-muted-foreground">{r.empty ? "Skipped for now" : r.text}</p>
            </div>
            <button type="button" onClick={() => go(r.step)} className="text-label font-bold text-primary underline underline-offset-2" aria-label={`Edit ${r.title}`}>
              Edit
            </button>
          </div>
        ))}
      </StepCard>
      <CustomerCodeCard data={data} patch={patch} title="Next, share your join code" />
    </div>
  );
}
