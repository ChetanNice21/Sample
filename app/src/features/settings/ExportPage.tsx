import { today as todayKey } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
const KINDS: { value: ExportKind; label: string; note: string }[] = [
  { value: "customers", label: "Customers", note: "Everyone with their address, phone and dues." },
  { value: "deliveries", label: "Deliveries", note: "One row per customer per day in the range." },
  { value: "bills", label: "Bills", note: "Closed-month bills, one row per customer per month." },
  { value: "payments", label: "Payments", note: "Money received, by the day it came in." },
];

/** Settings > Export data: customers, deliveries, bills or payments as CSV or Excel. Shows the read estimate first. */
export default function ExportPage() {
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
  const rangeError = !ranged ? "" : !from || !to || days < 1 ? "Choose a start date before the end date." : kind === "deliveries" && days > MAX_DELIVERY_DAYS ? `Choose at most ${MAX_DELIVERY_DAYS} days of deliveries at a time.` : "";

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
      if (!(e instanceof Error && e.message === "stopped")) toast.error("The export failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };
  const file = (ext: string) => `DoorDelee ${base.name} ${kind}${ranged ? ` ${from} to ${to}` : ` ${today}`}.${ext}`.replace(/[^\p{L}\p{N} ._-]+/gu, "");

  return (
    <>
      <header className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
        <div className="min-w-0">
          <h1 className="font-display text-heading">Export data</h1>
          <p className="text-caption text-muted-foreground">CSV or Excel, amounts in rupees</p>
        </div>
      </header>

      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <div className={card}>
          <h2 className="text-row font-bold">What to export</h2>
          <ChipGroup label="What to export">
            {KINDS.map((k) => <Chip key={k.value} selected={kind === k.value} onClick={() => setKind(k.value)}>{k.label}</Chip>)}
          </ChipGroup>
          <p className="text-caption text-muted-foreground">{KINDS.find((k) => k.value === kind)!.note}</p>
          {ranged && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></FormField>
              <FormField label="To" error={rangeError}><Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></FormField>
            </div>
          )}
          {kind === "bills" && <p className="text-caption text-muted-foreground">Months from {from.slice(0, 7)} to {to.slice(0, 7)} are included.</p>}
        </div>

        <div className={card}>
          <h2 className="text-row font-bold">Before you export</h2>
          {rangeError ? null : est === null ? (
            <p className="text-caption text-muted-foreground" aria-busy>Counting…</p>
          ) : est === "error" ? (
            <p role="alert" className="text-caption font-bold text-danger">Could not count. Exporting needs an internet connection.</p>
          ) : (
            <p className="text-label" data-testid="estimate">
              <span className="font-bold">{n(est.rows)} row{est.rows === 1 ? "" : "s"}</span>. Exporting reads about <span className="font-bold">{n(est.reads)}</span> documents
              {est.extra > 0 && ` (${n(est.extra)} of them are customer names for the bill or payment rows)`}. The free plan allows 50,000 reads a day.
            </p>
          )}
          {heavy && !tooBig && <NoticeBanner>This is a big export. Reads count against today's free limit; a smaller date range uses fewer.</NoticeBanner>}
          {tooBig && <NoticeBanner>More than {n(EXPORT_MAX_DOCS)} rows. Choose a shorter date range and export in parts.</NoticeBanner>}
          {empty && <p className="text-caption text-muted-foreground">Nothing to export for this choice.</p>}

          {busy ? (
            <>
              <p className="text-caption text-muted-foreground" aria-live="polite" aria-busy>Reading… {n(busy.rows)} rows so far.</p>
              <Button variant="outline" onClick={() => { stop.current.stop = true; }}>Stop</Button>
            </>
          ) : table ? (
            <>
              <p className="text-label font-bold">{n(table.rows.length - 1)} rows ready.</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => saveToDevice(new Blob([tableCsv(table)], { type: "text/csv;charset=utf-8" }), file("csv"))}><FileText aria-hidden /> CSV</Button>
                <Button onClick={() => void tableXlsx(table).then((b) => saveToDevice(b, file("xlsx")))}><FileSpreadsheet aria-hidden /> Excel</Button>
              </div>
            </>
          ) : (
            <Button disabled={!est || est === "error" || !!tooBig || !!empty} onClick={() => void run()}><Download aria-hidden /> Read the data</Button>
          )}
          <p className="text-caption text-muted-foreground">Text that starts with = + - or @ is saved with a leading ' so spreadsheets never run it as a formula.</p>
        </div>
      </div>
    </>
  );
}
