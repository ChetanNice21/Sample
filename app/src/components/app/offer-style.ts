import i18n from "i18next";
import { Gift, Megaphone, Milk, Sparkles, Tag, type LucideIcon } from "lucide-react";
import type { OfferColor, OfferIcon } from "@doordelee/shared";

export const OFFER_ICON: Record<OfferIcon, LucideIcon> = { megaphone: Megaphone, tag: Tag, sparkles: Sparkles, milk: Milk, gift: Gift };
/** Labels are getters so they follow the language at the moment they are read. */
export const OFFER_ICON_LABEL: Record<OfferIcon, string> = {
  get megaphone() { return i18n.t("shared:offerIcon.megaphone"); },
  get tag() { return i18n.t("shared:offerIcon.tag"); },
  get sparkles() { return i18n.t("shared:offerIcon.sparkles"); },
  get milk() { return i18n.t("shared:offerIcon.milk"); },
  get gift() { return i18n.t("shared:offerIcon.gift"); },
};
export const OFFER_COLOR_LABEL: Record<OfferColor, string> = {
  get amber() { return i18n.t("shared:offerColor.amber"); },
  get green() { return i18n.t("shared:offerColor.green"); },
  get red() { return i18n.t("shared:offerColor.red"); },
  get neutral() { return i18n.t("shared:offerColor.neutral"); },
};

/** Banner colours come from the DS status tokens only (text on its own bg), light and dark. */
export const OFFER_TONE: Record<OfferColor, { bg: string; fg: string; dot: string }> = {
  amber: { bg: "bg-warn-bg", fg: "text-warn", dot: "bg-warn-bg" },
  green: { bg: "bg-success-bg", fg: "text-success", dot: "bg-success-bg" },
  red: { bg: "bg-danger-bg", fg: "text-danger", dot: "bg-danger-bg" },
  neutral: { bg: "bg-surface2", fg: "text-pending", dot: "bg-surface2" },
};
