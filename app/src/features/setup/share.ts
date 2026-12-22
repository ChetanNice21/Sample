import type { JoinArea } from "@doordelee/shared";
import type { Lang } from "@doordelee/shared";
import { brand } from "@/config/brand";
import i18n from "@/i18n";
import { createJoinCode, lookupJoinCode } from "@/lib/join";
import type { SetupData } from "./data";

export const toJoinAreas = (areas: SetupData["areas"]): JoinArea[] =>
  areas.map(({ id, name, kind, wings }) => ({ id, name, kind, wings }));

export const joinLink = (code: string) => `${location.origin}/join/${code}`;

/** wa.me link. With a phone it opens that chat; without, WhatsApp asks who to send to. */
export function whatsappUrl(text: string, phone?: string): string {
  const to = phone && /^[6-9]\d{9}$/.test(phone) ? `91${phone}` : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** Invite texts go to other people, so pass the business's bill language (`lang`); without it they use the screen language. */
export const customerInviteText = (businessName: string, code: string, lang?: Lang) =>
  i18n.t("setup:inviteCustomer", { business: businessName, app: brand.name, link: joinLink(code), code, lng: lang });

export const staffInviteText = (name: string, businessName: string, code: string, lang?: Lang) =>
  i18n.t("setup:inviteStaff", { name, business: businessName, app: brand.name, link: joinLink(code), code, lng: lang });

/** Reuses the business's active code of this kind, or makes a new one. Needs a connection. */
export async function ensureJoinCode(data: SetupData, kind: "customer" | "staff"): Promise<string> {
  const existing = data.business.joinCodes?.[kind];
  if (existing && (await lookupJoinCode(existing))) return existing;
  return createJoinCode({
    businessId: data.bid,
    businessName: data.business.name,
    kind,
    areas: toJoinAreas(data.areas),
  });
}
