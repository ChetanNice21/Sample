/**
 * Offers (Phase 2 Step 6): businesses/{bid}/offers/{id}, text + colour + icon banners only (no images, no Storage).
 * Pure helpers so the owner form, the customer app and the tests share one definition of "who sees it, and when".
 *
 * Scheduling: `startsAt` is the instant the offer becomes visible. The customer app checks it against the clock and
 * the rules check it against server time (a customer can only read offers whose startsAt is in the past), so an
 * early device clock cannot show a scheduled offer. `validTill` is an IST day, inclusive.
 */

export type OfferColor = "amber" | "green" | "red" | "neutral";
export const OFFER_COLORS: readonly OfferColor[] = ["amber", "green", "red", "neutral"];
export type OfferIcon = "megaphone" | "tag" | "sparkles" | "milk" | "gift";
export const OFFER_ICONS: readonly OfferIcon[] = ["megaphone", "tag", "sparkles", "milk", "gift"];

export type OfferAudience =
  | { kind: "all" }
  | { kind: "areas"; areaIds: string[] }
  /** Customers the owner picked by name. Capped at MAX_OFFER_CUSTOMERS so the offer doc stays small. */
  | { kind: "customers"; customerIds: string[] };

/** Most customers one offer can name (about 20 chars each, far inside the 1 MiB doc limit; also keeps the picker usable). */
export const MAX_OFFER_CUSTOMERS = 200;

export interface Offer {
  businessId: string;
  title: string;
  message: string;
  color: OfferColor;
  icon: OfferIcon;
  /** Optional linked item: gives the customer an Order button. */
  itemId: string | null;
  packSizeId: string | null;
  offerText: string;
  /** Last day the offer shows, IST, inclusive. */
  validTill: string;
  audience: OfferAudience;
  /** When it becomes visible. For "send now" this is the creation time. */
  startsAt: unknown;
  /** How many customers the audience had when it was made (the "of 52" in the results). */
  reach: number;
  createdAt: unknown;
}

/** The slice of a customer the audience check needs. */
export interface AudienceMember {
  customerId: string;
  areaId: string | null;
}

export function audienceMatches(a: OfferAudience, m: AudienceMember): boolean {
  switch (a.kind) {
    case "all":
      return true;
    case "areas":
      return m.areaId != null && a.areaIds.includes(m.areaId);
    case "customers":
      return a.customerIds.includes(m.customerId);
    default:
      return false; // an older or unknown audience (for example the retired "items") shows to nobody
  }
}

export const audienceCount = (a: OfferAudience, members: AudienceMember[]): number => members.filter((m) => audienceMatches(a, m)).length;

const IST_MIN = 330;
const istDay = (now: Date) => new Date(now.getTime() + IST_MIN * 60_000).toISOString().slice(0, 10);

/** The instant of `HH:MM` on an IST day (fixed +05:30, like the rules). */
export function istInstant(day: string, minutes: number): Date {
  const [y = 1970, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - IST_MIN * 60_000 + minutes * 60_000);
}

export type OfferStatus = "scheduled" | "active" | "expired";

/** Scheduled until startsAt, active until the end of validTill (IST), expired after. */
export function offerStatus(o: { startsAt: Date; validTill: string }, now: Date = new Date()): OfferStatus {
  if (now < o.startsAt) return "scheduled";
  if (istDay(now) > o.validTill) return "expired";
  return "active";
}

/** True when this customer should see the offer now: started, not expired, in the audience, not muted. */
export function offerVisible(o: { startsAt: Date; validTill: string; audience: OfferAudience }, m: AudienceMember, now: Date, muted = false): boolean {
  return !muted && offerStatus(o, now) === "active" && audienceMatches(o.audience, m);
}

/** Why an offer cannot be saved (null = fine). `now` is checked so "send now" and past schedules are not confused. */
export function offerProblem(f: { title: string; validTill: string; startsAt: Date; audience: OfferAudience }, now: Date = new Date()): string | null {
  if (!f.title.trim()) return "Add a title.";
  if (f.title.trim().length > 80) return "The title is too long.";
  if (f.validTill < istDay(now)) return "Valid till is in the past.";
  if (istDay(f.startsAt) > f.validTill) return "Valid till is before the start.";
  if (f.audience.kind === "areas" && f.audience.areaIds.length === 0) return "Pick at least one society.";
  if (f.audience.kind === "customers" && f.audience.customerIds.length === 0) return "Pick at least one customer.";
  if (f.audience.kind === "customers" && f.audience.customerIds.length > MAX_OFFER_CUSTOMERS) return `Pick at most ${MAX_OFFER_CUSTOMERS} customers.`;
  return null;
}

/** One small doc per customer per offer: offers/{id}/views/{customerId}. Counting them gives "saw it" and "ordered". */
export interface OfferView {
  businessId: string;
  offerId: string;
  customerId: string;
  customerUid: string;
  ordered: boolean;
  seenAt: unknown;
  orderedAt?: unknown;
}

/** The text the owner shares on WhatsApp so customers who want an alert get it. */
export function offerShareText(businessName: string, o: { title: string; message: string; offerText: string; validTill: string }, validLabel: string, link: string): string {
  return [`*${o.title}*`, o.offerText && o.offerText, o.message && o.message, `Valid till ${validLabel}. ${businessName}`, link].filter(Boolean).join("\n");
}

/**
 * The customer's offers query is `startsAt <= T`, and the rules only allow it when T is at or before the server's time
 * (request.time). T comes from the device clock, so it starts a minute back; if the query is refused (a clock that runs
 * ahead) the app retries further back. An offer started inside the lag shows on the next refresh (hourly) instead.
 */
export const OFFER_QUERY_LAGS_MS = [60_000, 15 * 60_000, 12 * 3_600_000, 3 * 86_400_000] as const;

/** The `startsAt <=` bound for attempt `n` (0-based), or null when every lag was refused. */
export function offerQueryBound(nowMs: number, attempt: number): number | null {
  const lag = OFFER_QUERY_LAGS_MS[attempt];
  return lag == null ? null : nowMs - lag;
}
