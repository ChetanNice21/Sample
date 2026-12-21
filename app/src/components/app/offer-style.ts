import { Gift, Megaphone, Milk, Sparkles, Tag, type LucideIcon } from "lucide-react";
import type { OfferColor, OfferIcon } from "@doordelee/shared";

export const OFFER_ICON: Record<OfferIcon, LucideIcon> = { megaphone: Megaphone, tag: Tag, sparkles: Sparkles, milk: Milk, gift: Gift };
export const OFFER_ICON_LABEL: Record<OfferIcon, string> = { megaphone: "Announcement", tag: "Deal", sparkles: "New", milk: "Dairy", gift: "Gift" };
export const OFFER_COLOR_LABEL: Record<OfferColor, string> = { amber: "Amber", green: "Green", red: "Red", neutral: "Neutral" };

/** Banner colours come from the DS status tokens only (text on its own bg), light and dark. */
export const OFFER_TONE: Record<OfferColor, { bg: string; fg: string; dot: string }> = {
  amber: { bg: "bg-warn-bg", fg: "text-warn", dot: "bg-warn-bg" },
  green: { bg: "bg-success-bg", fg: "text-success", dot: "bg-success-bg" },
  red: { bg: "bg-danger-bg", fg: "text-danger", dot: "bg-danger-bg" },
  neutral: { bg: "bg-surface2", fg: "text-pending", dot: "bg-surface2" },
};
