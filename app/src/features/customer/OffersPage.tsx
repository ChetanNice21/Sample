import { Megaphone } from "lucide-react";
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
  const { vendor, offers, muted, setMuted } = useCustomer();
  const desktop = useIsDesktop();
  const mine = offers.filter((o) => o.bid === vendor.bid);
  const isMuted = muted.has(vendor.bid);
  return (
    <CustomerPage title="Offers" greeting={false}>
      {mine.length === 0 ? (
        <EmptyState icon={Megaphone} title={isMuted ? "Offers are muted" : "No offers right now"} body={isMuted ? `You will not see offers from ${vendor.name}. Delivery and bill updates still come through.` : `When ${vendor.name} has a special, it shows up here.`} action={isMuted ? <Button onClick={() => setMuted(vendor.bid, false)}>Unmute offers</Button> : undefined} />
      ) : (
        <div className={cn("grid gap-3", desktop && "grid-cols-2 gap-4")}>
          {mine.map((o) => (
            <OfferBanner key={o.id} vendorName={vendor.name} title={o.title} offerText={o.offerText || undefined} tail={`Till ${format(new Date(`${o.validTill}T00:00:00`), "EEE d MMM")}`} color={o.color} icon={o.icon} action={<Button size="sm" nativeButton={false} render={<Link to={`/c/offers/${o.id}?v=${vendor.bid}`} />}>{o.itemId ? "Order" : "View"}</Button>} />
          ))}
        </div>
      )}
      {mine.length > 0 && <button type="button" onClick={() => setMuted(vendor.bid, true)} className="mx-auto text-label font-semibold text-muted-foreground underline underline-offset-4">Mute offers from {vendor.name}</button>}
    </CustomerPage>
  );
}
