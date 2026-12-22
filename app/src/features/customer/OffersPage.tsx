import { Megaphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { format } from "@/i18n/date";
import { EmptyState } from "@/components/app/EmptyState";
import { OfferBanner } from "@/components/app/OfferBanner";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { useCustomer } from "./context";
import { CustomerPage } from "./CustomerPage";

/** Offers (desktop nav item, also the target of "see all"): every active offer from the picked vendor. */
export default function OffersPage() {
  const { t } = useTranslation("customer");
  const { vendor, offers, muted, setMuted } = useCustomer();
  const desktop = useIsDesktop();
  const mine = offers.filter((o) => o.bid === vendor.bid);
  const isMuted = muted.has(vendor.bid);
  return (
    <CustomerPage title={t("tabOffers")} greeting={false}>
      {mine.length === 0 ? (
        <EmptyState icon={Megaphone} title={isMuted ? t("offersMuted") : t("noOffers")} body={isMuted ? t("offersMutedBody", { name: vendor.name }) : t("noOffersBody", { name: vendor.name })} action={isMuted ? <Button onClick={() => setMuted(vendor.bid, false)}>{t("unmuteOffers")}</Button> : undefined} />
      ) : (
        <div className={cn("grid gap-3", desktop && "grid-cols-2 gap-4")}>
          {mine.map((o) => (
            <OfferBanner key={o.id} vendorName={vendor.name} title={o.title} offerText={o.offerText || undefined} tail={t("offerTill", { date: format(new Date(`${o.validTill}T00:00:00`), "EEE d MMM") })} color={o.color} icon={o.icon} action={<Button size="sm" nativeButton={false} render={<Link to={`/c/offers/${o.id}?v=${vendor.bid}`} />}>{o.itemId ? t("orderBtn") : t("viewBtn")}</Button>} />
          ))}
        </div>
      )}
      {mine.length > 0 && <button type="button" onClick={() => setMuted(vendor.bid, true)} className="mx-auto text-label font-semibold text-muted-foreground underline underline-offset-4">{t("muteOffersFrom", { name: vendor.name })}</button>}
    </CustomerPage>
  );
}
