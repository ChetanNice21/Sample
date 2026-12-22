import { today as todayKey } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { NoticeBanner } from "@/components/app/NoticeBanner";
import { saveToDevice } from "@/features/backup/files";
import { useOwner } from "@/features/owner/owner-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildExport, estimate, EXPORT_MAX_DOCS, EXPORT_WARN_READS, MAX_DELIVERY_DAYS, tableCsv, tableXlsx, type Estimate, type ExportKind, type Table } from "./export-data";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";
const n = (x: number) => x.toLocaleString("en-IN");
const KINDS = [
  { value: "customers", label: "expKindCustomers", note: "expKindCustomersNote" },
  { value: "deliveries", label: "expKindDeliveries", note: "expKindDeliveriesNote" },
  { value: "bills", label: "expKindBills", note: "expKindBillsNote" },
  { value: "payments", label: "expKindPayments", note: "expKindPaymentsNote" },
] as const satisfies readonly { value: ExportKind; label: string; note: string }[];

/** Settings > Export data: customers, deliveries, bills or payments as CSV or Excel. Shows the read estimate first. */
export default function ExportPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { base } = useOwner();
  const navigate = useNavigate();
  const today = todayKey(base.tz);
  const [kind, setKind] = useState<ExportKind>("customers");
  const [from, setFrom] = useState(format(addDays(parseISO(today), -30), "yyyy-MM-dd"));
  const [to, setTo] = useState(today);
  const [est, setEst] = useState<Estimate | "error" | null>(null);
  const [busy, setBusy] = useState<{ rows: number } | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const stop = useRef({ stop: false });

  const ranged = kind !== "customers";
  const days = ranged ? Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000) + 1 : 0;
  const rangeError = !ranged ? "" : !from || !to || days < 1 ? t("expRangeStart") : kind === "deliveries" && days > MAX_DELIVERY_DAYS ? t("expRangeMax", { max: MAX_DELIVERY_DAYS }) : "";

  useEffect(() => {
    let live = true;
    // Reset and count on every change; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTable(null);
    if (rangeError) {
      setEst(null);
      return;
    }
    setEst(null);
    estimate(base.bid, kind, { from, to }).then((e) => live && setEst(e)).catch(() => live && setEst("error"));
    return () => {
      live = false;
    };
  }, [base.bid, kind, from, to, rangeError]);

  const tooBig = est && est !== "error" && est.rows > EXPORT_MAX_DOCS;
  const empty = est && est !== "error" && est.rows === 0;
  const heavy = est && est !== "error" && est.reads >= EXPORT_WARN_READS;

  const run = async () => {
    stop.current = { stop: false };
    setBusy({ rows: 0 });
    try {
      setTable(await buildExport(base.bid, kind, { from, to }, base.areas, stop.current, (rows) => setBusy({ rows })));
    } catch (e) {
      if (!(e instanceof Error && e.message === "stopped")) toast.error(t("expFailed"));
    } finally {
      setBusy(null);
    }
  };
  const file = (ext: string) => `DoorDelee ${base.name} ${kind}${ranged ? ` ${from} to ${to}` : ` ${today}`}.${ext}`.replace(/[^\p{L}\p{N} ._-]+/gu, "");

  return (
    <>
      <header className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
        <div className="min-w-0">
          <h1 className="font-display text-heading">{t("expTitle")}</h1>
          <p className="text-caption text-muted-foreground">{t("expSubtitle")}</p>
        </div>
      </header>

      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <div className={card}>
          <h2 className="text-row font-bold">{t("expWhat")}</h2>
          <ChipGroup label={t("expWhat")}>
            {KINDS.map((k) => <Chip key={k.value} selected={kind === k.value} onClick={() => setKind(k.value)}>{t(k.label)}</Chip>)}
          </ChipGroup>
          <p className="text-caption text-muted-foreground">{t(KINDS.find((k) => k.value === kind)!.note)}</p>
          {ranged && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label={t("expFrom")}><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></FormField>
              <FormField label={t("expTo")} error={rangeError}><Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></FormField>
            </div>
          )}
          {kind === "bills" && <p className="text-caption text-muted-foreground">{t("expBillsMonths", { from: from.slice(0, 7), to: to.slice(0, 7) })}</p>}
        </div>

        <div className={card}>
          <h2 className="text-row font-bold">{t("expBefore")}</h2>
          {rangeError ? null : est === null ? (
            <p className="text-caption text-muted-foreground" aria-busy>{t("expCounting")}</p>
          ) : est === "error" ? (
            <p role="alert" className="text-caption font-bold text-danger">{t("expCountFailed")}</p>
          ) : (
            <p className="text-label" data-testid="estimate">
              <span className="font-bold">{t("expRows", { count: est.rows, n: n(est.rows) })}</span>. {t("expReadsBefore")} <span className="font-bold">{n(est.reads)}</span> {t("expReadsAfter")}
              {est.extra > 0 && ` ${t("expExtra", { n: n(est.extra) })}`}. {t("expFreeLimit")}
            </p>
          )}
          {heavy && !tooBig && <NoticeBanner>{t("expHeavy")}</NoticeBanner>}
          {tooBig && <NoticeBanner>{t("expTooBig", { max: n(EXPORT_MAX_DOCS) })}</NoticeBanner>}
          {empty && <p className="text-caption text-muted-foreground">{t("expEmpty")}</p>}

          {busy ? (
            <>
              <p className="text-caption text-muted-foreground" aria-live="polite" aria-busy>{t("expReading", { n: n(busy.rows) })}</p>
              <Button variant="outline" onClick={() => { stop.current.stop = true; }}>{t("expStop")}</Button>
            </>
          ) : table ? (
            <>
              <p className="text-label font-bold">{t("expReady", { count: table.rows.length - 1, n: n(table.rows.length - 1) })}</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => saveToDevice(new Blob([tableCsv(table)], { type: "text/csv;charset=utf-8" }), file("csv"))}><FileText aria-hidden /> {t("expCsv")}</Button>
                <Button onClick={() => void tableXlsx(table).then((b) => saveToDevice(b, file("xlsx")))}><FileSpreadsheet aria-hidden /> {t("expExcel")}</Button>
              </div>
            </>
          ) : (
            <Button disabled={!est || est === "error" || !!tooBig || !!empty} onClick={() => void run()}><Download aria-hidden /> {t("expRead")}</Button>
          )}
          <p className="text-caption text-muted-foreground">{t("expFormulaNote")}</p>
        </div>
      </div>
    </>
  );
}
