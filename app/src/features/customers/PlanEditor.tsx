import { type Item, type PlanLine, type Schedule, type ScheduleKind } from "@doordelee/shared";
import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { QuantityStepper } from "@/components/app/QuantityStepper";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";
import { SCHEDULE_KEY } from "./plan-text";

type Items = (Item & { id: string })[];

/** Default order lines (item, pack size, packs per delivery) and the schedule chips. */
export function PlanEditor({
  items,
  lines,
  schedule,
  onLines,
  onSchedule,
}: {
  items: Items;
  lines: PlanLine[];
  schedule: Schedule;
  onLines: (l: PlanLine[]) => void;
  onSchedule: (s: Schedule) => void;
}) {
  const { t } = useTranslation("customers");
  const set = (i: number, p: Partial<PlanLine>) => onLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const add = () => {
    const it = items[0];
    if (it) onLines([...lines, { itemId: it.id, packSizeId: it.packSizes[0]?.id ?? "", qty: 1 }]);
  };
  if (!items.length) return <p className="text-caption text-muted-foreground">{t("noItemsYet")}</p>;
  return (
    <div className="flex flex-col gap-4">
      {lines.map((l, i) => {
        const item = items.find((x) => x.id === l.itemId) ?? items[0]!;
        return (
          <div key={i} className="flex flex-col gap-2.5">
            <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
              <Select
                aria-label={t("item")}
                value={l.itemId}
                onChange={(e) => set(i, { itemId: e.target.value, packSizeId: items.find((x) => x.id === e.target.value)?.packSizes[0]?.id ?? "" })}
              >
                {items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
              <Select aria-label={t("packSize")} value={l.packSizeId} onChange={(e) => set(i, { packSizeId: e.target.value })}>
                {item.packSizes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
              <Button size="icon-sm" variant="outline" aria-label={t("removeItem")} onClick={() => onLines(lines.filter((_, j) => j !== i))}>
                <X />
              </Button>
            </div>
            <QuantityStepper label={t("packsLabel", { name: item.name })} value={l.qty} step={1} min={1} onChange={(qty) => set(i, { qty })} unit={t("pack", { count: l.qty })} />
          </div>
        );
      })}
      {lines.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold text-muted-foreground">{t("schedule")}</span>
          <ChipGroup label={t("schedule")}>
            {(Object.keys(SCHEDULE_KEY) as ScheduleKind[]).map((k) => (
              <Chip key={k} selected={schedule.kind === k} onClick={() => onSchedule({ kind: k })}>{t(SCHEDULE_KEY[k])}</Chip>
            ))}
          </ChipGroup>
        </div>
      )}
      <Button variant="ghost" className="self-start px-0" onClick={add}>
        <Plus aria-hidden /> {lines.length ? t("addAnotherItem") : t("addAnItem")}
      </Button>
    </div>
  );
}
