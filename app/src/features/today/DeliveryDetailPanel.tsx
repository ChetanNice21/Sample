import { useTranslation } from "react-i18next";
import { formatQty, type DeliveryLine, type DeliveryLogEntry } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";
import { Check, CircleX, History, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { AmountText } from "@/components/app/AmountText";
import { QuantityStepper } from "@/components/app/QuantityStepper";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/firebase";
import type { DeliveryRow } from "./data";
import { clockTime, describeLog } from "./helpers";

/** Desktop right panel (TD_d): today's items with steppers, Delivered / Not delivered, dues and recent deliveries. */
export function DeliveryDetailPanel({
  bid,
  row,
  place,
  onPartial,
  onDelivered,
  onNotDelivered,
}: {
  bid: string;
  row: DeliveryRow;
  place: string;
  onPartial: (lines: DeliveryLine[]) => void;
  onDelivered: () => void;
  onNotDelivered: () => void;
}) {
  const { t } = useTranslation(["today", "shared"]);
  const [due, setDue] = useState<number | null>(null);
  const [recent, setRecent] = useState<{ date: string; status: string }[]>([]);
  const [history, setHistory] = useState<string[] | "loading" | "error" | null>(null);
  // Who marked this delivery and when: read only when asked (owner only, a handful of small records).
  const showHistory = () => {
    setHistory("loading");
    void getDocs(query(collection(db, "businesses", bid, "deliveryLog"), where("deliveryId", "==", row.id), limit(20)))
      .then((s) =>
        setHistory(
          s.docs
            .map((d) => d.data() as DeliveryLogEntry)
            .sort((a, b) => ((b.at as { toMillis?: () => number })?.toMillis?.() ?? 0) - ((a.at as { toMillis?: () => number })?.toMillis?.() ?? 0))
            .map((e) => `${clockTime(new Date((e.at as { toMillis: () => number }).toMillis()), "Asia/Kolkata")}  ${describeLog(e)}`),
        ),
      )
      .catch(() => setHistory("error"));
  };

  useEffect(() => {
    let live = true;
    // Dues: the total cached on the customer doc (1 read, kept in step with the ledger). Recent: the previous five
    // days' records by id (no index needed).
    void getDoc(doc(db, "businesses", bid, "customers", row.customerId)).then((s) => live && setDue((s.get("duePaise") as number | undefined) ?? 0));
    const days = Array.from({ length: 5 }, (_, i) => format(addDays(parseISO(row.date), -(i + 1)), "yyyy-MM-dd"));
    void Promise.all(days.map((d) => getDoc(doc(db, "businesses", bid, "deliveries", `${d}_${row.customerId}`)))).then(
      (snaps) => live && setRecent(snaps.filter((s) => s.exists()).slice(0, 3).map((s) => ({ date: s.get("date") as string, status: s.get("status") as string }))),
    );
    return () => {
      live = false;
    };
  }, [bid, row.customerId, row.date]);

  const setQty = (i: number, v: number) => onPartial(row.lines.map((l, j) => (j === i ? { ...l, delivered: v === l.qty ? null : v } : l)));
  return (
    <aside aria-label={t("panel.aria")} className="flex flex-col gap-4 rounded-[14px] border border-border bg-surface p-4">
      <div>
        <p className="text-meta font-bold tracking-[0.08em] text-muted-foreground uppercase">{t("panel.selected")}</p>
        <h2 className="font-display text-heading">{row.customerName}</h2>
        <p className="flex items-center gap-1 text-caption text-muted-foreground"><MapPin className="size-4" aria-hidden /> {place}</p>
      </div>
      <hr className="border-border" />
      <p className="text-label font-semibold text-muted-foreground">{t("panel.todaysItems")}</p>
      {row.lines.map((l, i) => (
        <div key={l.itemId + l.packSizeId} className="flex items-center justify-between gap-3">
          <span className="text-body font-bold">{l.itemName}</span>
          <QuantityStepper label={l.itemName} value={l.delivered ?? l.qty} unit={l.unit} step={l.qty >= 1 ? 0.5 : 0.25} onChange={(v) => setQty(i, v)} />
        </div>
      ))}
      {row.extras.map((e, i) => (
        <p key={i} className="text-caption font-semibold text-warn">
          + {formatQty(e.qty)} {e.unit} {e.itemName} {e.orderId ? t("panel.oneTimeOrder") : t("panel.extra")}
        </p>
      ))}
      <Button size="lg" onClick={onDelivered}><Check aria-hidden /> {t("panel.delivered")}</Button>
      <Button size="lg" variant="outline" onClick={onNotDelivered}><CircleX aria-hidden /> {t("shared:status.notDelivered")}</Button>
      <hr className="border-border" />
      <div>
        <p className="text-label font-semibold text-muted-foreground">{t("panel.dues")}</p>
        {due == null ? <p className="text-caption text-muted-foreground">{t("shared:actions.loading")}</p> : <AmountText paise={due} size="amount" tone={due > 0 ? "due" : "default"} />}
      </div>
      <hr className="border-border" />
      <div className="flex flex-col gap-2">
        <p className="text-label font-semibold text-muted-foreground">{t("panel.recent")}</p>
        {recent.length === 0 && <p className="text-caption text-muted-foreground">{t("panel.nothingRecorded")}</p>}
        {recent.map((r) => (
          <div key={r.date} className="flex items-center justify-between">
            <span className="text-body">{format(parseISO(r.date), "EEE d MMM")}</span>
            <StatusChip status={r.status === "delivered" ? "delivered" : r.status === "notDelivered" ? "notDelivered" : "pending"} />
          </div>
        ))}
      </div>
      <hr className="border-border" />
      <div className="flex flex-col gap-2">
        <p className="text-label font-semibold text-muted-foreground">{t("changeHistory")}</p>
        {history === null && <Button size="sm" variant="outline" className="self-start" onClick={showHistory}><History aria-hidden /> {t("panel.showWho")}</Button>}
        {history === "loading" && <p className="text-caption text-muted-foreground">{t("shared:actions.loading")}</p>}
        {history === "error" && <p className="text-caption text-danger">{t("panel.loadError")}</p>}
        {Array.isArray(history) && history.length === 0 && <p className="text-caption text-muted-foreground">{t("panel.noChanges")}</p>}
        {Array.isArray(history) && history.map((h, i) => <p key={i} className="text-caption">{h}</p>)}
      </div>
    </aside>
  );
}
