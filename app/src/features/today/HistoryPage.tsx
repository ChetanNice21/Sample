import { useTranslation } from "react-i18next";
import { today as todayKey, type DeliveryLogEntry } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { db } from "@/lib/firebase";
import { clockTime, describeLog } from "./helpers";

type Entry = DeliveryLogEntry & { id: string };
const ms = (t: unknown) => (t as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
const clock = (t: unknown) => clockTime(new Date(ms(t)), "Asia/Kolkata");
const PAGE = 40;

/** Change history for a day: who marked what and when. Owner only; one read of up to 300 small records per day opened. */
export default function HistoryPage() {
  const { t } = useTranslation(["today", "shared", "common"]);
  const { base } = useOwner();
  const today = todayKey(base.tz);
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Entry[] | "error" | null>(null);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let live = true;
    // Date equality only (no index); newest first is sorted here.
    void getDocs(query(collection(db, "businesses", base.bid, "deliveryLog"), where("date", "==", date), limit(300)))
      .then((s) => live && setRows(s.docs.map((d) => ({ ...(d.data() as DeliveryLogEntry), id: d.id })).sort((a, b) => ms(b.at) - ms(a.at))))
      .catch(() => live && setRows("error"));
    return () => {
      live = false;
    };
  }, [base.bid, date]);

  const go = (d: string) => {
    setRows(null);
    setShown(PAGE);
    setDate(d);
  };
  const list = Array.isArray(rows) ? rows : [];
  return (
    <>
      <header className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label={t("common:back")} nativeButton={false} render={<Link to="../today" />}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <p className="text-label font-semibold text-muted-foreground">{base.name}</p>
          <h1 className="font-display text-heading">{t("changeHistory")}</h1>
        </div>
      </header>
      <div className="flex items-center justify-between gap-2 rounded-[14px] border border-border bg-surface p-2">
        <Button size="icon-sm" variant="outline" aria-label={t("historyPage.previousDay")} onClick={() => go(format(addDays(parseISO(date), -1), "yyyy-MM-dd"))}><ChevronLeft /></Button>
        <p className="text-body font-semibold">{format(parseISO(date), "EEEE, d MMM yyyy")}</p>
        <Button size="icon-sm" variant="outline" aria-label={t("historyPage.nextDay")} disabled={date >= today} onClick={() => go(format(addDays(parseISO(date), 1), "yyyy-MM-dd"))}><ChevronRight /></Button>
      </div>
      {rows === null && <p className="text-caption text-muted-foreground">{t("shared:actions.loading")}</p>}
      {rows === "error" && <EmptyState title={t("historyPage.errorTitle")} body={t("historyPage.errorBody")} action={<Button onClick={() => go(date)}>{t("shared:actions.retry")}</Button>} />}
      {Array.isArray(rows) && list.length === 0 && <EmptyState title={t("historyPage.emptyTitle")} body={t("historyPage.emptyBody")} />}
      {list.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-[14px] border border-border bg-surface">
          {list.slice(0, shown).map((e) => (
            <li key={e.id} className="flex items-start gap-3 p-3">
              <span className="w-[72px] shrink-0 text-caption font-semibold text-muted-foreground">{clock(e.at)}</span>
              <span className="min-w-0 flex-1 text-body">{describeLog(e)}{e.kind === "mark" && e.note ? <span className="block text-caption text-muted-foreground">{e.note}</span> : null}</span>
            </li>
          ))}
        </ul>
      )}
      {list.length > shown && <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>{t("historyPage.showMore", { count: list.length - shown })}</Button>}
      {list.length >= 300 && <p className="text-caption text-warn">{t("historyPage.capped")}</p>}
    </>
  );
}
