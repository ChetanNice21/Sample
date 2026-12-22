import {
  FIELD_LABEL,
  guessMapping,
  IMPORT_FIELDS,
  IMPORT_MAX_ROWS,
  IMPORT_REQUIRED,
  IMPORT_TEMPLATE_CSV,
  planBatches,
  problemRowsCsv,
  STATUS_TEXT,
  summarize,
  validateRows,
  type ImportField,
  type ImportMapping,
  type ImportRow,
} from "@doordelee/shared";
import { ArrowLeft, Check, Download, FileUp, TriangleAlert } from "lucide-react";
import { useMemo, useRef, useState } from "react";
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
const CSV = "text/csv;charset=utf-8";

type Stage = "pick" | "map" | "checking" | "review" | "running" | "done";

/** Customers > Add > Import: choose a CSV or Excel file, check the columns, see a dry run, then add in batches. */
export default function ImportPage() {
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
  const missing = IMPORT_REQUIRED.filter((f) => mapping[f] === undefined).map((f) => FIELD_LABEL[f]);
  if (needsPlace) missing.push("Flat or house number");

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const t = await readTable(file);
      setTable(t);
      setFileName(file.name);
      setMapping(guessMapping(t[0]!));
      setRows([]);
      setResult(null);
      setStage("map");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The file could not be read.");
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
    if (!navigator.onLine) return setError("Checking for duplicates needs an internet connection.");
    setStage("checking");
    try {
      const body = table.slice(1);
      const areaIds = [...new Set(body.map((r) => (mapping.area === undefined ? "" : (r[mapping.area] ?? "").replace(/\s+/g, " ").trim().toLowerCase())).filter(Boolean))]
        .map((nm) => base.areas.find((a) => a.name.replace(/\s+/g, " ").trim().toLowerCase() === nm)?.id)
        .filter((x): x is string => !!x);
      const ex = await loadExistingKeys(base.bid, areaIds);
      setExistingReads(ex.reads);
      setCapped(ex.capped);
      setRows(validateRows(body, mapping, ctx, ex.keys));
      setStage("review");
    } catch {
      setError("Could not check existing customers. Check your connection and try again.");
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
    if (!r.error) toast.success(`${r.added} customer${r.added === 1 ? "" : "s"} added`);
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
        <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/customers`)}><ArrowLeft /></Button>
        <h1 className="font-display text-heading">Import customers</h1>
      </div>
      {stage !== "running" && <AddTabs bid={base.bid} current="import" />}
      {error && <NoticeBanner>{error}</NoticeBanner>}

      {stage === "pick" && (
        <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
          <div className={card}>
            <h2 className="text-row font-bold">Choose your list</h2>
            <p className="text-caption text-muted-foreground">
              A CSV or Excel file with one customer per row. Customers already in DoorDelee are never changed, and importing the same file twice adds nobody twice.
            </p>
            <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-label font-bold text-primary-foreground has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-success-bg">
              <FileUp className="size-5" aria-hidden /> Choose a file
              <input type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <Button variant="outline" onClick={sample}><Download aria-hidden /> Download a sample file</Button>
          </div>
          <div className={card}>
            <h2 className="text-row font-bold">What the file needs</h2>
            <ul className="list-disc pl-5 text-caption text-muted-foreground">
              <li>A header row, then one customer per row (up to {IMPORT_MAX_ROWS} are added per run; run it again for the rest).</li>
              <li>The society or area must already exist in DoorDelee (add it in setup first); so must the wing and the item.</li>
              <li>Phone numbers like 98765 43210 or +91 98765 43210 are fine. Opening due is an amount in rupees.</li>
              <li>Schedule: daily, alternate days, weekdays or sundays (blank means daily).</li>
            </ul>
          </div>
        </div>
      )}

      {stage === "map" && (
        <>
          <div className={card}>
            <h2 className="text-row font-bold">Match the columns</h2>
            <p className="text-caption text-muted-foreground">{fileName}: {n(table.length - 1)} row{table.length === 2 ? "" : "s"}. We guessed the columns; change any that are wrong.</p>
            <div className="grid gap-3 min-[1200px]:grid-cols-2">
              {IMPORT_FIELDS.map((f) => {
                const col = mapping[f];
                const sampleValue = col === undefined ? "" : table[1]?.[col];
                return (
                  <FormField key={f} label={`${FIELD_LABEL[f]}${IMPORT_REQUIRED.includes(f) ? " *" : ""}`} hint={sampleValue ? `First row: ${sampleValue}` : undefined}>
                    <Select value={col === undefined ? "" : String(col)} onChange={(e) => setCol(f, e.target.value)}>
                      <option value="">Not in my file</option>
                      {headers.map((h, i) => <option key={i} value={i}>{h.trim() || `Column ${i + 1}`}</option>)}
                    </Select>
                  </FormField>
                );
              })}
            </div>
            {missing.length > 0 && <p role="alert" className="text-caption font-bold text-danger">Still needed: {missing.join(", ")}.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={reset}>Choose another file</Button>
            <Button disabled={missing.length > 0} onClick={() => void check()}>Check the file</Button>
          </div>
        </>
      )}

      {stage === "checking" && <p className="text-muted-foreground" aria-busy>Checking your file and your existing customers…</p>}

      {stage === "review" && (
        <>
          <div className={card}>
            <h2 className="text-row font-bold">Check before adding</h2>
            <p className="text-caption text-muted-foreground">Nothing has been added yet. This is what would happen.</p>
            <div className="grid grid-cols-2 gap-2 min-[1200px]:grid-cols-5">
              <CountTile value={summary.add} label="Will be added" />
              <CountTile value={summary.invalid} label="Invalid" />
              <CountTile value={summary.existing} label="Already customers" />
              <CountTile value={summary.duplicateInFile} label="Duplicates in file" />
              <CountTile value={summary.later} label="Next run" />
            </div>
            <p className="text-caption text-muted-foreground">
              Adding uses up to {n(summary.writes)} writes ({summary.withDues} with an opening due). The duplicate check read {n(existingReads)} existing customers. The free plan allows 20,000 writes and 50,000 reads a day.
            </p>
            {capped && <NoticeBanner>You have a very large society; duplicates were checked against its first 3,000 customers only.</NoticeBanner>}
            {summary.later > 0 && <NoticeBanner tone="info">{n(summary.later)} more rows are valid. After this run, choose the file again to add them.</NoticeBanner>}
          </div>

          {problems.length > 0 && (
            <div className={card}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-row font-bold">Rows that will not be added</h2>
                <Button size="sm" variant="outline" onClick={download}><Download aria-hidden /> Download</Button>
              </div>
              <ul className="flex flex-col gap-2">
                {problems.slice(0, 20).map((r) => (
                  <li key={r.line} className="flex items-start gap-2.5 rounded-[12px] bg-warn-bg p-3 text-warn">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
                    <span className="min-w-0 text-label">
                      <span className="font-bold">Row {r.line} · {STATUS_TEXT[r.status]}</span>
                      <span className="block break-words">{r.problems.join("; ")}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {problems.length > 20 && <p className="text-caption text-muted-foreground">And {n(problems.length - 20)} more. Download the file to see all of them, fix it and import again.</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setStage("map")}>Change columns</Button>
            <Button disabled={summary.add === 0} onClick={() => void go()}><Check aria-hidden /> Add {n(summary.add)} customer{summary.add === 1 ? "" : "s"}</Button>
          </div>
        </>
      )}

      {stage === "running" && (
        <div className={card} aria-live="polite">
          <h2 className="text-row font-bold">Adding customers…</h2>
          <ProgressBar value={progress.total ? progress.done / progress.total : 0} label="Import progress" />
          <p className="text-caption text-muted-foreground">{n(progress.done)} of {n(progress.total)} done. Keep this page open.</p>
          <Button variant="outline" onClick={() => { stop.current.stop = true; }}>Stop after this batch</Button>
        </div>
      )}

      {stage === "done" && result && (
        <div className={card}>
          <h2 className="text-row font-bold">{result.error ? "Import stopped" : "Import finished"}</h2>
          <div className="grid grid-cols-2 gap-2">
            <CountTile value={result.added} label="Customers added" />
            <CountTile value={result.skipped} label="Skipped (already there)" />
          </div>
          {result.error && <p role="alert" className="text-caption font-bold text-danger">{result.error}</p>}
          {summary.later > 0 && !result.error && <p className="text-caption text-muted-foreground">{n(summary.later)} more rows are waiting: choose the file again to add them.</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={reset}>{result.error || summary.later > 0 ? "Choose the file again" : "Import another file"}</Button>
            <Button onClick={() => navigate(`/o/${base.bid}/customers`)}>View customers</Button>
          </div>
        </div>
      )}
    </>
  );
}
