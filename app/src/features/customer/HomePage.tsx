import {
  allVendorsSummary,
  formatMinutes,
  isOpenForChanges,
  monthToDate,
  tomorrow,
  today,
} from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { Bell, ChevronRight, Package, Pause, Phone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { StatusChip } from "@/components/app/StatusChip";
import { TomorrowCard } from "@/components/app/TomorrowCard";
import { vendorStyle } from "@/components/app/vendor";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { useCustomer, type VendorData } from "./context";
import { CustomerPage } from "./CustomerPage";
import { saveDayChange, useMonthDeliveries, type DeliveryDoc } from "./data";
import { OfferCarousel } from "./OfferCarousel";
import { dayView, toPlanLines } from "./plan";

const card = "rounded-[14px] border border-border bg-surface p-4";

/**
 * The "All vendors" summary (brief §6): today's status for every linked vendor and, with two or more, each vendor's
 * month so far on its own row. Never a combined total, bill or payment. Tapping a row switches to that vendor.
 * No extra reads: it uses the month's deliveries (one query for all vendors) and the rates already loaded per vendor.
 */
function TodayStrip({ vendors, current, onPick, docs, day }: { vendors: VendorData[]; current: string; onPick: (bid: string) => void; docs: Record<string, DeliveryDoc[]>; day: string }) {
  const { t: tr } = useTranslation("customer");
  const many = vendors.length > 1;
  const rows = allVendorsSummary(
    vendors.map((v) => ({ bid: v.bid, rates: v.rates, view: dayView(v, day) })),
    vendors.flatMap((v) => docs[v.bid] ?? []),
    day,
  );
  const monthName = format(parseISO(day), "MMM");
  return (
    <section className={card} aria-label={many ? tr("ariaAllVendorsToday") : tr("today")}>
      <h2 className="mb-2 text-meta font-bold tracking-wide text-muted-foreground uppercase">{many ? tr("allVendorsToday") : tr("today")}</h2>
      <ul className="flex flex-col gap-3">
        {vendors.map((v, i) => {
          const r = rows[i]!;
          const view = dayView(v, day);
          const d = docs[v.bid]?.find((x) => x.date === day);
          const items = (d?.lines ?? view.lines).map((l) => ("itemName" in l ? l.itemName : l.name).split(" –")[0]).join(", ");
          const t = r.today;
          const chip =
            t.kind === "delivered" ? <StatusChip status="delivered">{t.at ? tr("deliveredAt", { time: format(t.at, "h:mm a") }) : tr("delivered")}</StatusChip>
            : t.kind === "notDelivered" ? <StatusChip status="notDelivered" />
            : t.kind === "skipped" ? <StatusChip status="skipped" />
            : t.kind === "pending" ? <StatusChip status="pending" />
            : <span className="text-meta font-semibold text-muted-foreground">{tr("noDelivery")}</span>;
          const label = (
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-2 text-row font-semibold">
                <span className={cn("size-2.5 shrink-0 rounded-full", vendorStyle(v.index).dot)} aria-hidden />
                <span className="min-w-0 break-words">{v.name}{items ? ` · ${items}` : ""}</span>
              </span>
              {t.kind === "notDelivered" && t.reason && <span className="pl-[18px] text-caption text-danger">{t.reason}</span>}
              {many && (
                <span className="pl-[18px] text-caption text-muted-foreground">
                  {tr("monthSoFar", { month: monthName })} <AmountText paise={r.month.paise} className="text-foreground" />
                  {r.month.unpriced ? ` ${tr("someNotPriced")}` : ""}
                </span>
              )}
            </span>
          );
          return (
            <li key={v.bid}>
              {many ? (
                <button
                  type="button"
                  onClick={() => onPick(v.bid)}
                  aria-current={v.bid === current ? "true" : undefined}
                  className="-mx-2 flex w-[calc(100%+16px)] items-center justify-between gap-3 rounded-[10px] px-2 py-1 text-left outline-none hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
                >
                  {label}
                  {chip}
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  {label}
                  {chip}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Tomorrow({ v, uid, now }: { v: VendorData; uid: string; now: Date }) {
  const { t } = useTranslation("customer");
  const day = tomorrow(undefined, now);
  const view = dayView(v, day);
  const cutoff = v.profile?.cutoff;
  const title = t("tomorrowTitle", { day: format(parseISO(day), "EEE d") });
  if (!v.loaded) return <div className={cn(card, "h-40 animate-pulse bg-surface2")} aria-busy aria-label={t("loadingTomorrow")} />;
  if (!view.plan || !view.lines.length) {
    return (
      <section className={card}>
        <h2 className="font-display text-section">{title}</h2>
        <p className="mt-1 text-caption text-muted-foreground">{t("noRegularOrder", { name: v.name })}</p>
      </section>
    );
  }
  const open = cutoff ? isOpenForChanges(day, cutoff, now) : true;
  const until = cutoff ? t(open ? "until" : "closedAt", { time: formatMinutes(cutoff.cutoffMin) }) : "";
  const phone = v.profile?.phone;
  if (view.paused || view.closed || !view.scheduled) {
    return (
      <section className={card}>
        <h2 className="font-display text-section">{title}</h2>
        <p className="mt-1 text-caption text-muted-foreground">
          {view.closed
            ? t(view.closed === "outOfStock" ? "closedOutOfStock" : "closedHoliday", { name: v.name })
            : view.paused
              ? t("pausedDay")
              : t("notScheduled", { name: v.name })}
        </p>
      </section>
    );
  }
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const apply = (packs: Record<string, number>, skip: boolean) => {
    const regular = !skip && view.lines.every((l) => (packs[l.id] ?? l.packs) === l.regularPacks);
    saveDayChange(v, uid, day, { skip, lines: toPlanLines(view.lines, packs), regular }).catch(() =>
      toast.error([cutoff ? t("changesClosed", { time: formatMinutes(cutoff.cutoffMin) }) : t("changesClosedNoTime"), phone ? t("pleaseCall") : ""].filter(Boolean).join(" ")),
    );
  };
  const packsNow = Object.fromEntries(view.lines.map((l) => [l.id, l.packs]));
  const note = offline
    ? t("offlineSaved")
    : view.skip
      ? t("savedSkipped")
      : view.changed
        ? t("savedChanged")
        : t("savedSame");
  return (
    <TomorrowCard
      title={title}
      until={until}
      lines={view.lines.map((l) => ({ id: l.id, name: l.name, usual: view.usualText(l), qty: l.packs * l.step, step: l.step, unit: l.unit }))}
      onQty={(id, q) => {
        const l = view.lines.find((x) => x.id === id)!;
        apply({ ...packsNow, [id]: Math.round(q / l.step) }, false);
      }}
      skip={view.skip}
      onSkip={(s) => apply(packsNow, s)}
      skipLabel={view.lines.length === 1 ? t("noItemTomorrow", { item: view.lines[0]!.name.split(" –")[0]!.toLowerCase() }) : t("skipTomorrow")}
      locked={!open}
      lockedNote={
        <>
          {t("lockedNote", { time: cutoff ? formatMinutes(cutoff.cutoffMin) : "", name: v.name })}
          {phone && (
            <a href={`tel:${phone}`} className="mt-2 flex h-11 w-fit items-center gap-2 rounded-[12px] border-[1.5px] border-border px-3.5 font-bold text-foreground">
              <Phone className="size-4" aria-hidden /> {t("callName", { name: v.name })}
            </a>
          )}
        </>
      }
      note={note}
    />
  );
}

function MonthSoFar({ v, docs, now }: { v: VendorData; docs: DeliveryDoc[]; now: Date }) {
  const { t } = useTranslation("customer");
  const m = monthToDate(v.bid, docs, v.rates, today(undefined, now));
  return (
    <section className={card} aria-label={t("monthAria")}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-row font-bold">{t("monthSoFarTitle", { month: format(now, "MMMM") })}</h2>
        <AmountText paise={m.paise} size="amount" />
      </div>
      <p className="mt-1 text-caption text-muted-foreground">
        {t("daysDelivered", { count: m.delivered })}{m.skipped ? ` · ${t("skippedCount", { count: m.skipped })}` : ""} · {t("nameOnly", { name: v.name })}
      </p>
      <p className="mt-1 text-meta text-muted-foreground">
        {t(m.unpriced ? "estimateUnpriced" : "estimate")}
      </p>
      <Button size="lg" block className="mt-3" nativeButton={false} render={<Link to={`/c/pay?v=${v.bid}`} />}>
        {t("payNow", { name: v.name })}
      </Button>
    </section>
  );
}

/** CustomerHome (mobile) and CHO_d (desktop): today per vendor, tomorrow's change, pause, month so far. */
export default function HomePage() {
  const { t } = useTranslation("customer");
  const { uid, vendors, vendor, setVendor, now, offers, muted, setMuted, seenAt } = useCustomer();
  const desktop = useIsDesktop();
  const day = today(undefined, now);
  const month = day.slice(0, 7);
  const { byVendor } = useMonthDeliveries(uid, `${month}-01`, `${month}-31`);
  const pause = (
    <Link to={`/c/pause?v=${vendor.bid}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-border bg-surface px-4 py-2 text-row font-bold">
      <Pause className="size-5" aria-hidden />
      <span className="flex-1">{t("pauseRange")}</span>
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
    </Link>
  );
  const order = (
    <Link to={`/c/order?v=${vendor.bid}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-border bg-surface px-4 py-2 text-row font-bold">
      <Package className="size-5" aria-hidden />
      <span className="flex-1">{t("changeOrOnce")}</span>
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
    </Link>
  );
  const mine = offers.filter((o) => o.bid === vendor.bid);
  const unread = mine.filter((o) => o.startsAt.getTime() > (seenAt[vendor.bid] ?? 0)).length;
  const isMuted = muted.has(vendor.bid);
  const offers_ = (
    <>
      <OfferCarousel offers={mine} vendor={vendor} uid={uid} />
      <p className="flex items-center gap-2 text-label font-semibold text-primary">
        <Bell className="size-4 shrink-0" aria-hidden />
        <Link to={`/c/notifications?v=${vendor.bid}`} className="hover:underline">{unread > 0 ? t("newInNotifications", { count: unread }) : t("notifications")}</Link>
        <span aria-hidden>·</span>
        <button type="button" className="font-semibold hover:underline" onClick={() => setMuted(vendor.bid, !isMuted)}>{isMuted ? t("unmuteOffers") : t("muteOffers")}</button>
      </p>
    </>
  );
  const today_ = <TodayStrip vendors={vendors} current={vendor.bid} onPick={setVendor} docs={byVendor} day={day} />;
  const tomorrow_ = <Tomorrow v={vendor} uid={uid} now={now} />;
  const month_ = <MonthSoFar v={vendor} docs={byVendor[vendor.bid] ?? []} now={now} />;
  return (
    <CustomerPage title={t("tabHome")} bell top={desktop ? undefined : today_}>
      {desktop ? (
        <div className="grid grid-cols-2 items-start gap-6">
          <div className="col-span-2">{offers_}</div>
          <div className="flex flex-col gap-4">{today_}{month_}</div>
          <div className="flex flex-col gap-4">{tomorrow_}{order}{pause}</div>
        </div>
      ) : (
        <>
          {offers_}
          {tomorrow_}
          {order}
          {pause}
          {month_}
        </>
      )}
    </CustomerPage>
  );
}
