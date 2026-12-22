import { useTranslation } from "react-i18next";
import type { OfferColor, OfferIcon } from "@doordelee/shared";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { OFFER_ICON, OFFER_TONE } from "./offer-style";

/** The card a customer sees (CHO_m carousel). Text, colour and icon only; no image. */
export function OfferBanner({
  vendorName,
  title,
  offerText,
  tail,
  color,
  icon,
  action,
  className,
}: {
  vendorName: string;
  title: string;
  offerText?: string;
  tail: string;
  color: OfferColor;
  icon: OfferIcon;
  action?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation("shared");
  const tone = OFFER_TONE[color];
  const Icon = OFFER_ICON[icon];
  return (
    <div className={cn("flex min-h-[158px] flex-col justify-between gap-3 rounded-[16px] border border-border p-4", tone.bg, className)}>
      <div>
        <p className={cn("flex items-center gap-1.5 text-meta font-bold tracking-wide uppercase", tone.fg)}>
          <Icon className="size-4" aria-hidden /> {t("offerFrom", { vendor: vendorName })}
        </p>
        <h3 className="mt-2 font-display text-section leading-tight text-foreground">{title}</h3>
        {offerText && <p className="mt-1 text-label text-foreground">{offerText}</p>}
      </div>
      <div className="flex items-end justify-between gap-3">
        <span className="text-caption text-muted-foreground">{tail}</span>
        {action}
      </div>
    </div>
  );
}

/** Small tinted square with the offer icon (notification rows, owner list). */
export function OfferGlyph({ color, icon, className }: { color: OfferColor; icon: OfferIcon; className?: string }) {
  const tone = OFFER_TONE[color];
  const Icon = OFFER_ICON[icon];
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center rounded-[12px]", tone.bg, tone.fg, className)}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}
