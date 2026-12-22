import { DEFAULT_CUTOFF, MAX_PACKS, firstOpenDay, formatPaise, isOpenForChanges, rateOn } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Check, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { EmptyState } from "@/components/app/EmptyState";
import { OfferBanner } from "@/components/app/OfferBanner";
import { OFFER_TONE } from "@/components/app/offer-style";
import { QuantityStepper } from "@/components/app/QuantityStepper";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCustomer } from "./context";
import { placeOneTimeOrder, sendOrQueue } from "./data";
import { recordOrdered, recordSeen } from "./offers";

const short = (d: string) => format(parseISO(d), "EEE d MMM");

/**
 * OFD_m / OFD_d: one offer. "Order" places a one-time order through the same code and cutoff as C4 (placeOneTimeOrder:
 * deterministic id, before the cutoff, billed only once delivered), then marks the offer "ordered" for the owner's results.
 */
export default function OfferPage() {
  const { t } = useTranslation("customer");
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { uid, vendor: v, offers, muted, setMuted, now } = useCustomer();
  const offer = offers.find((o) => o.id === id && o.bid === v.bid);
  const [qty, setQty] = useState(1);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (offer) recordSeen(v, uid, offer.id);
  }, [offer, v, uid]);

  const back = `/c/home?v=${v.bid}`;
  if (!offer) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
        <Link to={back} aria-label={t("back")} className="grid size-11 place-items-center rounded-full hover:bg-surface2"><ArrowLeft className="size-6" /></Link>
        <EmptyState icon={Tag} title={t("offerNA")} body={t("offerNABody")} action={<Button nativeButton={false} render={<Link to={back} />}>{t("backHome")}</Button>} />
      </div>
    );
  }
  const cutoff = v.profile?.cutoff ?? DEFAULT_CUTOFF;
  const item = v.items.find((i) => i.id === offer.itemId);
  const pack = item?.packSizes.find((p) => p.id === offer.packSizeId) ?? item?.packSizes[0];
  const first = firstOpenDay(cutoff, now);
  const days = Array.from({ length: 14 }, (_, i) => format(addDays(parseISO(first), i), "yyyy-MM-dd")).filter((d) => d <= offer.validTill && isOpenForChanges(d, cutoff, now));
  const on = days.includes(date) ? date : (days[0] ?? "");
  const rate = item && pack && on ? rateOn(v.rates, item.id, pack.id, on) : null;
  const closed = () => toast.error([t("ordersClosedDay"), v.profile?.phone ? t("pleaseCall") : ""].filter(Boolean).join(" "));
  const place = async () => {
    if (!item || !pack || !on) return;
    setBusy(true);
    try {
      const r = await sendOrQueue(placeOneTimeOrder(v, uid, { date: on, itemId: item.id, packSizeId: pack.id, packs: qty }), closed);
      void recordOrdered(v, uid, offer.id).catch(() => {});
      setDone(true);
      toast.success(r === "sent" ? t("orderedFor", { date: short(on) }) : t("savedOffline"));
    } catch {
      closed();
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <header className="flex items-center gap-3">
        <Link to={back} aria-label={t("back")} className="grid size-11 place-items-center rounded-full hover:bg-surface2"><ArrowLeft className="size-6" /></Link>
        <div>
          <h1 className="font-display text-heading leading-tight">{t("offerTitle")}</h1>
          <p className="text-caption text-muted-foreground">{v.name}</p>
        </div>
      </header>
      <section className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4" aria-label={t("offerTitle")}>
        <OfferBanner vendorName={v.name} title={offer.title} tail="" color={offer.color} icon={offer.icon} className="min-h-0 py-6 [&_h3]:text-heading" />
        {offer.message && <p className="text-body text-muted-foreground">{offer.message}</p>}
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-section text-primary">{offer.offerText}</p>
          <span className={cn("shrink-0 rounded-full px-3 py-1 text-meta font-bold whitespace-nowrap", OFFER_TONE[offer.color].bg, OFFER_TONE[offer.color].fg)}>{t("validTill", { date: short(offer.validTill) })}</span>
        </div>
      </section>
      {item && pack && (
        <section className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4" aria-label={t("orderBtn")}>
          <div>
            <h2 className="font-display text-section">{t("orderItem", { item: item.name, pack: pack.label })}</h2>
            <p className="text-caption text-muted-foreground">{t("oneTimeAdded")}</p>
          </div>
          {days.length === 0 ? (
            <p className="text-caption text-muted-foreground">{v.profile?.phone ? t("offerClosedCall", { name: v.name }) : t("offerClosed")}</p>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-label font-semibold">
                {t("deliverOn")}
                <Select value={on} onChange={(e) => setDate(e.target.value)}>{days.map((d) => <option key={d} value={d}>{short(d)}</option>)}</Select>
              </label>
              <div className="flex items-center justify-between gap-3">
                <span className="text-row font-bold">{t("quantity")}</span>
                <QuantityStepper label={t("packs")} solidPlus value={qty} step={1} min={1} max={MAX_PACKS} onChange={setQty} />
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-row font-bold">{t("addsToBill", { month: format(parseISO(on), "MMMM") })}</span>
                <span data-num className="text-row font-bold">{rate != null ? formatPaise(rate * qty) : "-"}</span>
              </div>
              <Button size="lg" block disabled={busy || done} onClick={() => void place()}><Check aria-hidden /> {done ? t("orderPlaced") : t("placeOneTime")}</Button>
              <p className="text-caption text-muted-foreground">{t("seenInList", { name: v.name, day: on ? format(parseISO(on), "EEEE") : t("thatDay") })}</p>
            </>
          )}
        </section>
      )}
      <button type="button" onClick={() => { setMuted(v.bid, !muted.has(v.bid)); if (!muted.has(v.bid)) { toast.success(t("offersFromMuted", { name: v.name })); navigate(back); } }} className="mx-auto text-label font-semibold text-muted-foreground underline underline-offset-4">
        {muted.has(v.bid) ? t("unmuteOffersFrom", { name: v.name }) : t("muteOffersFrom", { name: v.name })}
      </button>
    </div>
  );
}
