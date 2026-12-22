import { format } from "@/i18n/date";
import i18n from "i18next";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { OfferBanner } from "@/components/app/OfferBanner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { VendorData } from "./context";
import { recordSeen, type CustomerOffer } from "./offers";

const till = (d: string) => i18n.t("customer:offerTill", { date: format(new Date(`${d}T00:00:00`), "EEE d MMM") });

/**
 * Banner carousel on the vendor's home (CHO_m / CHO_d): swipe sideways, dots below. The banner that is on screen is
 * recorded as "seen" (one small doc per customer per offer, written once).
 */
export function OfferCarousel({ offers, vendor, uid }: { offers: CustomerOffer[]; vendor: VendorData; uid: string }) {
  const { t } = useTranslation("customer");
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const shown = offers[Math.min(active, offers.length - 1)];
  useEffect(() => {
    if (shown) recordSeen(vendor, uid, shown.id);
  }, [shown, vendor, uid]);
  if (!offers.length) return null;
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const w = (first?.offsetWidth ?? 1) + 12;
    setActive(Math.round(el.scrollLeft / w));
  };
  return (
    <section aria-label={t("tabOffers")} className="flex flex-col gap-2">
      <div ref={ref} onScroll={onScroll} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {offers.map((o) => (
          <OfferBanner
            key={o.id}
            className={cn("w-[88%] shrink-0 snap-start sm:w-[420px]", offers.length === 1 && "w-full sm:w-full")}
            vendorName={vendor.name}
            title={o.title}
            offerText={o.offerText || undefined}
            tail={till(o.validTill)}
            color={o.color}
            icon={o.icon}
            action={
              <Button size="sm" nativeButton={false} render={<Link to={`/c/offers/${o.id}?v=${vendor.bid}`} />}>
                {o.itemId ? t("orderBtn") : t("viewBtn")}
              </Button>
            }
          />
        ))}
      </div>
      {offers.length > 1 && (
        <div className="flex justify-center gap-1.5" aria-hidden>
          {offers.map((o, i) => <span key={o.id} className={cn("h-1.5 rounded-full bg-border", i === active ? "w-5 bg-primary" : "w-1.5")} />)}
        </div>
      )}
    </section>
  );
}
