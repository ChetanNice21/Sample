import type { Lang } from "@doordelee/shared";
import { billWords } from "@doordelee/shared";
import { format as fnsFormat, type FormatOptions } from "date-fns";
import type { Locale } from "date-fns";
import i18n from "i18next";

/** date-fns locales for Hindi and Marathi, loaded only when needed (English is date-fns' default). */
const locales: Partial<Record<Lang, Locale>> = {};

const MR_DAYS = { long: ["रविवार", "सोमवार", "मंगळवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"], short: ["रवि", "सोम", "मंगळ", "बुध", "गुरु", "शुक्र", "शनि"], narrow: ["र", "सो", "मं", "बु", "गु", "शु", "श"] };

/** date-fns 4 has no Marathi locale: Hindi's patterns and AM/PM, with Marathi month and day names. */
function marathi(base: Locale): Locale {
  const w = billWords("mr");
  return {
    ...base,
    code: "mr",
    localize: {
      ...base.localize,
      month: (n: number, o?: { width?: string }) => (o?.width === "wide" ? w.monthsLong[n] : w.monthsShort[n]) ?? "",
      day: (n: number, o?: { width?: string }) => (o?.width === "wide" ? MR_DAYS.long[n] : o?.width === "narrow" ? MR_DAYS.narrow[n] : MR_DAYS.short[n]) ?? "",
    } as Locale["localize"],
  };
}

export async function loadDateLocale(lang: Lang): Promise<void> {
  if (lang === "hi" && !locales.hi) locales.hi = (await import("date-fns/locale/hi")).hi;
  if (lang === "mr" && !locales.mr) locales.mr = marathi((await import("date-fns/locale/hi")).hi);
}

/** date-fns `format` in the current language. Same patterns as before ("d MMM, h:mm a"); digits stay 0-9. */
export function format(date: Date | number | string, pattern: string, options?: FormatOptions): string {
  const locale = locales[i18n.language as Lang];
  return fnsFormat(date, pattern, locale ? { locale, ...options } : options);
}
