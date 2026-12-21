import { SCHEDULE_LABEL, type Item, type PlanLine, type Schedule } from "@doordelee/shared";

type Items = (Item & { id: string })[];

/** "Milk – Cow 1 L daily + Ghee 500 g". */
export function describePlan(items: Items, lines: PlanLine[], schedule: Schedule): string {
  if (!lines.length) return "No default order";
  const parts = lines.map((l) => {
    const it = items.find((x) => x.id === l.itemId);
    const pack = it?.packSizes.find((p) => p.id === l.packSizeId)?.label ?? "";
    return `${l.qty > 1 ? `${l.qty} × ` : ""}${it?.name ?? "Item"} ${pack}`.trim();
  });
  return `${parts.join(" + ")} · ${SCHEDULE_LABEL[schedule.kind].toLowerCase()}`;
}
