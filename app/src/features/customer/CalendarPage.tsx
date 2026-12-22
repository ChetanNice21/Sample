import { canComplain, formatQty, today } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { CalendarMonth, type DayState } from "@/components/app/CalendarMonth";
import { StatusChip } from "@/components/app/StatusChip";
import { useCustomer } from "./context";
import { CustomerPage } from "./CustomerPage";
import { useMonthDeliveries } from "./data";
import { dayView } from "./plan";

/** C1: the month in colours for one vendor, and what happened on the chosen day. */
export default function CalendarPage() {
  const { t } = useTranslation("customer");
  const { uid, vendor, now } = useCustomer();
  const day = today(undefined, now);
  const [month, setMonth] = useState(day.slice(0, 7));
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? day;
  const { byVendor, ready } = useMonthDeliveries(uid, `${month}-01`, `${month}-31`);
  const docs = byVendor[vendor.bid] ?? [];

  const states: Record<string, DayState> = {};
  for (let d = 1; d <= 31; d++) {
    const key = `${month}-${String(d).padStart(2, "0")}`;
    const doc = docs.find((x) => x.date === key);
    if (doc) {
      states[key] = doc.status === "delivered" ? "delivered" : doc.status === "skipped" ? "skipped" : doc.status === "notDelivered" ? "notDelivered" : "none";
    } else if (key >= day) {
      // No sheet yet: show what the customer already set up (a skip or a pause).
      const v = dayView(vendor, key);
      if (v.scheduled && (v.skip || v.paused || v.closed)) states[key] = "skipped";
    }
  }

  const doc = docs.find((x) => x.date === selected);
  const view = dayView(vendor, selected);
  const heading = format(parseISO(selected), "EEE d MMM");
  let chip: React.ReactNode = null;
  let body: React.ReactNode = <p className="text-caption text-muted-foreground">{t("noDeliveryOn", { name: vendor.name })}</p>;
  if (doc) {
    const lines = doc.lines.map((l) => `${l.itemName} ${formatQty(l.delivered ?? l.qty)} ${l.unit}`).join(", ");
    chip = doc.status === "pending" ? <StatusChip status="pending" /> : <StatusChip status={doc.status} />;
    body = (
      <>
        <p className="text-caption text-muted-foreground">
          {lines}
          {doc.status === "notDelivered" ? ` · ${t("suffixNotDelivered")}` : doc.status === "skipped" ? ` · ${t("suffixSkipped")}` : ""}
        </p>
        {doc.status === "notDelivered" && (
          <p className="text-label">{t("reasonFromVendor", { reason: doc.reason ? doc.reason.toLowerCase() : t("reasonNotGiven") })}</p>
        )}
        {doc.status === "skipped" && (
          <p className="text-label">
            {doc.note === "Holiday" ? t("calHoliday", { name: vendor.name }) : doc.note === "Out of stock" ? t("calOutOfStock") : doc.note?.includes("Paused") ? t("calPaused") : t("calSkipped")}
          </p>
        )}
        {doc.extras.length > 0 && <p className="text-label">{t("extra", { items: doc.extras.map((e) => `${e.itemName} ${formatQty(e.qty)} ${e.unit}`).join(", ") })}</p>}
      </>
    );
  } else if (view.scheduled && selected >= day) {
    chip = view.skip || view.paused || view.closed ? <StatusChip status="skipped" /> : <StatusChip status="pending" />;
    body = (
      <p className="text-caption text-muted-foreground">
        {view.closed ? (view.closed === "outOfStock" ? t("futureOutOfStock") : t("futureHoliday")) : view.paused ? t("futurePaused") : view.skip ? t("futureSkipped") : view.lines.map((l) => `${l.name} ${formatQty(l.packs * l.step)} ${l.unit}`).join(", ")}
      </p>
    );
  }

  return (
    <CustomerPage title={t("tabCalendar")}>
      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <CalendarMonth month={month} states={states} selected={selected} onSelect={setPicked} onMonth={(m) => { setMonth(m); setPicked(null); }} canNext={month < day.slice(0, 7)} />
        <section className="flex flex-col gap-2 rounded-[14px] border border-border bg-surface p-4" aria-live="polite" aria-busy={!ready}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-section">{heading}</h2>
            {chip}
          </div>
          {body}
          {doc && doc.status !== "skipped" && canComplain(selected, day) && (
            <Link to={`/c/not-received?v=${vendor.bid}&d=${selected}`} className="mt-1 flex h-11 w-fit items-center rounded-[12px] border-[1.5px] border-border px-3.5 text-label font-bold text-foreground">
              {t("notReceivedLink")}
            </Link>
          )}
        </section>
      </div>
    </CustomerPage>
  );
}
