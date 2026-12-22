import {
  fileAreaIds,
  guessMapping,
  IMPORT_FIELDS,
  IMPORT_MAX_ROWS,
  IMPORT_REQUIRED,
  IMPORT_TEMPLATE_CSV,
  planBatches,
  problemRowsCsv,
  summarize,
  validateRows,
  type ImportField,
  type ImportMapping,
  type ImportRow,
} from "@doordelee/shared";
import { ArrowLeft, Check, Download, FileUp, TriangleAlert } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { CountTile } from "@/components/app/CountTile";
import { FormField } from "@/components/app/FormField";
import { NoticeBanner } from "@/components/app/NoticeBanner";
import { ProgressBar } from "@/components/app/ProgressBar";
import { Select } from "@/components/app/SelectField";
import { saveToDevice } from "@/features/backup/files";
import { useOwner } from "@/features/owner/owner-context";
import { Button } from "@/components/ui/button";
import { AddTabs } from "./AddTabs";
import { loadExistingKeys, runImport, type ImportResult } from "./import-data";
import { readTable } from "./import-file";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";
const n = (x: number) => x.toLocaleString("en-IN");
const FIELD_KEY = { name: "fieldName", phone: "fieldPhone", area: "fieldArea", wing: "fieldWing", flat: "fieldFlat", houseNo: "fieldHouseNo", item: "fieldItem", pack: "fieldPack", qty: "fieldQty", schedule: "fieldSchedule", openingDue: "fieldOpeningDue" } as const satisfies Record<ImportField, string>;
const STATUS_KEY = { ok: "willAdd", invalid: "invalid", duplicateInFile: "dupInFileOne", existing: "alreadyCustomer", later: "nextRun" } as const;
const CSV = "text/csv;charset=utf-8";

type Stage = "pick" | "map" | "checking" | "review" | "running" | "done";

/** Customers > Add > Import: choose a CSV or Excel file, check the columns, see a dry run, then add in batches. */
export default function ImportPage() {
  const { t } = useTranslation(["customers", "common"]);
  const { base } = useOwner();
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>("pick");
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [existingReads, setExistingReads] = useState(0);
  const [capped, setCapped] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0, added: 0, skipped: 0 });
  const [result, setResult] = useState<ImportResult | null>(null);
  const stop = useRef({ stop: false });

  const headers = table[0] ?? [];
  const ctx = useMemo(() => ({ areas: base.areas, items: base.items }), [base.areas, base.items]);
  const summary = useMemo(() => summarize(rows), [rows]);
  const needsPlace = mapping.flat === undefined && mapping.houseNo === undefined;
  const missing = IMPORT_REQUIRED.filter((f) => mapping[f] === undefined).map((f) => t(FIELD_KEY[f]));
  if (needsPlace) missing.push(t("needPlace"));

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const tbl = await readTable(file);
      setTable(tbl);
      setFileName(file.name);
      setMapping(guessMapping(tbl[0]!));
      setRows([]);
      setResult(null);
      setStage("map");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("readFailed"));
    }
  };

  const setCol = (f: ImportField, v: string) =>
    setMapping((m) => {
      const next = { ...m };
      // A column can feed one field only: taking it from another field clears that one.
      if (v === "") delete next[f];
      else {
        const i = Number(v);
        for (const k of IMPORT_FIELDS) if (next[k] === i) delete next[k];
        next[f] = i;
      }
      return next;
    });

  const check = async () => {
    setError("");
    if (!navigator.onLine) return setError(t("needsInternet"));
    setStage("checking");
    try {
      const body = table.slice(1);
      // Same matching as the row check, so every society a row will be added to has its customers read.
      const ex = await loadExistingKeys(base.bid, fileAreaIds(body, mapping, base.areas));
      setExistingReads(ex.reads);
      setCapped(ex.capped);
      setRows(validateRows(body, mapping, ctx, ex.keys));
      setStage("review");
    } catch {
      setError(t("checkFailed"));
      setStage("map");
    }
  };

  const go = async () => {
    const batches = planBatches(rows);
    stop.current = { stop: false };
    setProgress({ done: 0, total: batches.reduce((x, b) => x + b.length, 0), added: 0, skipped: 0 });
    setStage("running");
    const r = await runImport(base.bid, base.tz, batches, setProgress, stop.current);
    setResult(r);
    setStage("done");
    if (!r.error) toast.success(t("customersAdded", { count: r.added }));
  };

  const problems = rows.filter((r) => r.status !== "ok");
  const download = () => saveToDevice(new Blob([problemRowsCsv(headers, rows)], { type: CSV }), "DoorDelee import problems.csv");
  const sample = () => saveToDevice(new Blob([IMPORT_TEMPLATE_CSV], { type: CSV }), "DoorDelee customers sample.csv");
  const reset = () => {
    setStage("pick");
    setTable([]);
    setRows([]);
    setResult(null);
    setError("");
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={() => navigate(`/o/${base.bid}/customers`)}><ArrowLeft /></Button>
        <h1 className="font-display text-heading">{t("impTitle")}</h1>
      </div>
      {stage !== "running" && <AddTabs bid={base.bid} current="import" />}
      {error && <NoticeBanner>{error}</NoticeBanner>}

      {stage === "pick" && (
        <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
          <div className={card}>
            <h2 className="text-row font-bold">{t("chooseList")}</h2>
            <p className="text-caption text-muted-foreground">
              {t("chooseListBody")}
            </p>
            <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-label font-bold text-primary-foreground has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-offset-2">
              <FileUp className="size-5" aria-hidden /> {t("chooseFile")}
              <input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <Button variant="outline" onClick={sample}><Download aria-hidden /> {t("sampleFile")}</Button>
          </div>
          <div className={card}>
            <h2 className="text-row font-bold">{t("needsTitle")}</h2>
            <ul className="list-disc pl-5 text-caption text-muted-foreground">
              <li>{t("need1", { max: IMPORT_MAX_ROWS })}</li>
              <li>{t("need2")}</li>
              <li>{t("need3")}</li>
              <li>{t("need4")}</li>
            </ul>
          </div>
        </div>
      )}

      {stage === "map" && (
        <>
          <div className={card}>
            <h2 className="text-row font-bold">{t("matchCols")}</h2>
            <p className="text-caption text-muted-foreground">{t("matchBody", { file: fileName, rows: t("rowCount", { count: table.length - 1, n: n(table.length - 1) }) })}</p>
            <div className="grid gap-3 min-[1200px]:grid-cols-2">
              {IMPORT_FIELDS.map((f) => {
                const col = mapping[f];
                const sampleValue = col === undefined ? "" : table[1]?.[col];
                return (
                  <FormField key={f} label={`${t(FIELD_KEY[f])}${IMPORT_REQUIRED.includes(f) ? " *" : ""}`} hint={sampleValue ? t("firstRow", { v: sampleValue }) : undefined}>
                    <Select value={col === undefined ? "" : String(col)} onChange={(e) => setCol(f, e.target.value)}>
                      <option value="">{t("notInFile")}</option>
                      {headers.map((h, i) => <option key={i} value={i}>{h.trim() || t("colN", { n: i + 1 })}</option>)}
                    </Select>
                  </FormField>
                );
              })}
            </div>
            {missing.length > 0 && <p role="alert" className="text-caption font-bold text-danger">{t("stillNeeded", { list: missing.join(", ") })}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={reset}>{t("chooseAnother")}</Button>
            <Button disabled={missing.length > 0} onClick={() => void check()}>{t("checkFile")}</Button>
          </div>
        </>
      )}

      {stage === "checking" && <p className="text-muted-foreground" aria-busy>{t("checking")}</p>}

      {stage === "review" && (
        <>
          <div className={card}>
            <h2 className="text-row font-bold">{t("reviewTitle")}</h2>
            <p className="text-caption text-muted-foreground">{t("reviewBody")}</p>
            <div className="grid grid-cols-2 gap-2 min-[1200px]:grid-cols-5">
              <CountTile value={summary.add} label={t("willAdd")} />
              <CountTile value={summary.invalid} label={t("invalid")} />
              <CountTile value={summary.existing} label={t("alreadyCustomers")} />
              <CountTile value={summary.duplicateInFile} label={t("dupInFile")} />
              <CountTile value={summary.later} label={t("nextRun")} />
            </div>
            <p className="text-caption text-muted-foreground">
              {t("costNote", { writes: n(summary.writes), dues: summary.withDues, reads: n(existingReads) })}
            </p>
            {capped && <NoticeBanner>{t("cappedNote")}</NoticeBanner>}
            {summary.later > 0 && <NoticeBanner tone="info">{t("laterNote", { n: n(summary.later) })}</NoticeBanner>}
          </div>

          {problems.length > 0 && (
            <div className={card}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-row font-bold">{t("problemsTitle")}</h2>
                <Button size="sm" variant="outline" onClick={download}><Download aria-hidden /> {t("download")}</Button>
              </div>
              <ul className="flex flex-col gap-2">
                {problems.slice(0, 20).map((r) => (
                  <li key={r.line} className="flex items-start gap-2.5 rounded-[12px] bg-warn-bg p-3 text-warn">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
                    <span className="min-w-0 text-label">
                      <span className="font-bold">{t("rowStatus", { line: r.line, status: t(STATUS_KEY[r.status]) })}</span>
                      <span className="block break-words">{r.problems.join("; ")}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {problems.length > 20 && <p className="text-caption text-muted-foreground">{t("andMore", { n: n(problems.length - 20) })}</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setStage("map")}>{t("changeCols")}</Button>
            <Button disabled={summary.add === 0} onClick={() => void go()}><Check aria-hidden /> {t("addNCustomers", { count: summary.add, n: n(summary.add) })}</Button>
          </div>
        </>
      )}

      {stage === "running" && (
        <div className={card} aria-live="polite">
          <h2 className="text-row font-bold">{t("adding")}</h2>
          <ProgressBar value={progress.total ? progress.done / progress.total : 0} label={t("progressLabel")} />
          <p className="text-caption text-muted-foreground">{t("progressText", { done: n(progress.done), total: n(progress.total) })}</p>
          <Button variant="outline" onClick={() => { stop.current.stop = true; }}>{t("stopBatch")}</Button>
        </div>
      )}

      {stage === "done" && result && (
        <div className={card}>
          <h2 className="text-row font-bold">{result.error ? t("importStopped") : t("importFinished")}</h2>
          <div className="grid grid-cols-2 gap-2">
            <CountTile value={result.added} label={t("customersAddedTile")} />
            <CountTile value={result.skipped} label={t("skippedTile")} />
          </div>
          {result.error && <p role="alert" className="text-caption font-bold text-danger">{result.error}</p>}
          {summary.later > 0 && !result.error && <p className="text-caption text-muted-foreground">{t("waiting", { n: n(summary.later) })}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={reset}>{result.error || summary.later > 0 ? t("chooseAgain") : t("importAnother")}</Button>
            <Button onClick={() => navigate(`/o/${base.bid}/customers`)}>{t("viewCustomers")}</Button>
          </div>
        </div>
      )}
    </>
  );
}
