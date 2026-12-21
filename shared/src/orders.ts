import { addDays, format, parseISO } from "date-fns";
import type { DeliveryLine, DeliveryStatus, PlanLine } from "./model";

/**
 * Customer changes for one day (skip or other quantities) and pauses. A customer writes these straight to
 * Firestore; the rules refuse any write after the cutoff, using the same IST arithmetic as `cutoffAt` below.
 */

/** businesses/{bid}/orderChanges/{date_customerId}. `skip` = no delivery that day; `lines` = packs per plan line. */
export interface OrderChange {
  businessId: string;
  date: string;
  customerId: string;
  customerUid: string;
  skip: boolean;
  lines: PlanLine[];
  updatedAt: unknown;
}

/** businesses/{bid}/pauses/{id}: no deliveries from `from` to `to`, both included. Paused days are not billed. */
export interface Pause {
  businessId: string;
  customerId: string;
  customerUid: string;
  from: string;
  to: string;
  by: "customer" | "owner";
  createdAt: unknown;
}

/**
 * businesses/{bid}/oneTimeOrders/{date_customerId_itemId_packSizeId}: an extra pack or two of an item on one day
 * (ghee, say). The owner's sheet adds it as an extra on that day's delivery (billed only once delivered, at the rate
 * of that day). A customer writes it straight to Firestore before the cutoff, like an order change.
 */
export interface OneTimeOrder {
  businessId: string;
  date: string;
  customerId: string;
  customerUid: string;
  itemId: string;
  packSizeId: string;
  packs: number;
  createdAt: unknown;
}
export const oneTimeOrderId = (date: string, customerId: string, itemId: string, packSizeId: string) => `${date}_${customerId}_${itemId}_${packSizeId}`;

export interface CutoffSettings {
  /** Minutes after midnight, IST. */
  cutoffMin: number;
  /** "nightBefore": changes for day D close the evening before; "sameDay": they close on D itself. */
  cutoffApplies: "nightBefore" | "sameDay";
}

export const DEFAULT_CUTOFF: CutoffSettings = { cutoffMin: 21 * 60, cutoffApplies: "nightBefore" };
export const MAX_PACKS = 20;
export const MAX_PAUSE_DAYS = 90;
const IST_MIN = 330;

/** The moment changes for `day` stop being accepted. India only: fixed +05:30, as in firestore.rules. */
export function cutoffAt(day: string, s: CutoffSettings = DEFAULT_CUTOFF): Date {
  const [y = 1970, m = 1, d = 1] = day.split("-").map(Number);
  const midnightIst = Date.UTC(y, m - 1, d) - IST_MIN * 60_000;
  return new Date(midnightIst + s.cutoffMin * 60_000 - (s.cutoffApplies === "nightBefore" ? 86_400_000 : 0));
}

export const isOpenForChanges = (day: string, s: CutoffSettings, now: Date = new Date()): boolean => now < cutoffAt(day, s);

const istDay = (now: Date) => new Date(now.getTime() + IST_MIN * 60_000).toISOString().slice(0, 10);

/** The first day a customer can still change: tomorrow before the cutoff, the day after after it (or today for same-day cutoffs). */
export function firstOpenDay(s: CutoffSettings, now: Date = new Date()): string {
  let day = istDay(now);
  for (let i = 0; i < 4 && !isOpenForChanges(day, s, now); i++) day = format(addDays(parseISO(day), 1), "yyyy-MM-dd");
  return day;
}

export const isPausedOn = (pauses: Pick<Pause, "from" | "to">[], day: string): boolean => pauses.some((p) => p.from <= day && day <= p.to);

/** Days in a pause, from and to included. */
export function pauseLength(from: string, to: string): number {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000) + 1;
}

/**
 * Applies a customer's change to a planned day. Lines not mentioned stay as planned; zero packs removes a line;
 * a day with no lines left is skipped. Packs are clamped, so a bad write cannot order a truckload.
 */
export function applyOrderChange(lines: DeliveryLine[], change: Pick<OrderChange, "skip" | "lines"> | undefined): { status: DeliveryStatus; lines: DeliveryLine[] } {
  if (!change) return { status: "pending", lines };
  if (change.skip) return { status: "skipped", lines };
  const out: DeliveryLine[] = [];
  for (const l of lines) {
    const c = change.lines.find((x) => x.itemId === l.itemId && x.packSizeId === l.packSizeId);
    if (!c) {
      out.push(l);
      continue;
    }
    const packs = Math.min(MAX_PACKS, Math.max(0, Number.isFinite(c.qty) ? c.qty : l.packs));
    if (packs === 0) continue;
    const perPack = l.packs > 0 ? l.qty / l.packs : 1;
    out.push({ ...l, packs, qty: Math.round(packs * perPack * 1000) / 1000 });
  }
  return out.length ? { status: "pending", lines: out } : { status: "skipped", lines };
}
