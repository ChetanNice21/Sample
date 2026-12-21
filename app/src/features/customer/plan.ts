import { SCHEDULE_LABEL, formatQty, isPausedOn, isScheduledOn, isoWeekday, type Plan, type PlanLine, type ScheduleKind } from "@doordelee/shared";
import type { VendorData } from "./context";

const WHEN: Record<ScheduleKind, string> = { daily: "daily", alternate: "on alternate days", weekdays: "on weekdays", sundays: "on Sundays" };

export type DayLine = {
  id: string;
  itemId: string;
  packSizeId: string;
  name: string;
  unit: string;
  /** Quantity of one pack in the item's unit: the stepper's step. */
  step: number;
  regularPacks: number;
  packs: number;
};

export type DayView = {
  plan: Plan | null;
  /** False when the vendor does not deliver that weekday or the schedule skips it. */
  scheduled: boolean;
  paused: boolean;
  skip: boolean;
  lines: DayLine[];
  /** The customer changed something for this day. */
  changed: boolean;
  usualText: (l: DayLine) => string;
};

/** The plan in force on a day: the latest one that started on or before it. */
export function planOn(plans: Plan[], day: string): Plan | null {
  let best: Plan | null = null;
  for (const p of plans) if (p.effectiveFrom <= day && (!best || p.effectiveFrom >= best.effectiveFrom)) best = p;
  return best;
}

/** One vendor's day for this customer: the regular plan with their change and pauses applied. */
export function dayView(v: VendorData, day: string): DayView {
  const plan = planOn(v.plans, day);
  const change = v.changes.find((c) => c.date === day);
  const scheduled = !!plan && (v.profile?.days ?? [1, 2, 3, 4, 5, 6, 7]).includes(isoWeekday(day)) && isScheduledOn(plan.schedule, day);
  const lines: DayLine[] = [];
  for (const l of plan?.items ?? ([] as PlanLine[])) {
    const item = v.items.find((i) => i.id === l.itemId);
    const pack = item?.packSizes.find((p) => p.id === l.packSizeId);
    if (!item || !pack) continue;
    const c = change?.lines.find((x) => x.itemId === l.itemId && x.packSizeId === l.packSizeId);
    lines.push({ id: `${l.itemId}:${l.packSizeId}`, itemId: l.itemId, packSizeId: l.packSizeId, name: item.name, unit: item.unit, step: pack.qty, regularPacks: l.qty, packs: c ? c.qty : l.qty });
  }
  const when = plan ? WHEN[plan.schedule.kind] ?? SCHEDULE_LABEL[plan.schedule.kind].toLowerCase() : "";
  return {
    plan,
    scheduled,
    paused: isPausedOn(v.pauses, day),
    skip: !!change?.skip,
    lines,
    changed: !!change,
    usualText: (l) => `${formatQty(l.regularPacks * l.step)} ${l.unit} ${when}`,
  };
}

/** Plan lines as written to an orderChange: packs per line. */
export const toPlanLines = (lines: DayLine[], packs: Record<string, number>): PlanLine[] =>
  lines.map((l) => ({ itemId: l.itemId, packSizeId: l.packSizeId, qty: packs[l.id] ?? l.packs }));
