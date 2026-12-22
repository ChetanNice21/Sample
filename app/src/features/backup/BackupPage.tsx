import { backupCounts, RESTORE_WRITES_PER_DAY, type BackupFile } from "@doordelee/shared";
import { differenceInCalendarDays } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Cloud, CloudUpload, Download, FileText, History, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { BackupRow } from "@/components/app/BackupRow";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { CountTile } from "@/components/app/CountTile";
import { NoticeBanner } from "@/components/app/NoticeBanner";
import { ProgressBar } from "@/components/app/ProgressBar";
import { Toggle } from "@/components/app/Toggle";
import { TypedConfirmSheet } from "@/components/app/TypedConfirmSheet";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { db } from "@/lib/firebase";
import { doc, updateDoc } from "firebase/firestore";
import { cachedDriveToken, DriveError, driveErrorText, driveToken, FOLDER_NAME } from "./drive";
import { parseBackupBytes } from "./files";
import { abandonRestore, continueRestore, loadRestoreJob, RestorePaused, startRestore, type RestoreJob, type RestoreStep } from "./restore";
import { BackupCancelled, fetchBackup, listBackups, runBackup, type BackupListItem, type BackupStep } from "./run";
import { currentCounts } from "./snapshot";
import { backupStale, backupState } from "./status";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";
const when = (d: Date | string) => format(new Date(d), "d MMM, h:mm a");
const n = (x: number) => x.toLocaleString("en-IN");
function errorText(e: unknown): string {
  if (e instanceof DriveError) return driveErrorText(e);
  const m = e instanceof Error ? e.message : "";
  if (m === "offline" || !navigator.onLine) return "Backups and restores need an internet connection.";
  if ((e as { code?: string })?.code === "permission-denied") return "Firestore refused a write. Check that the latest security rules are published, then Resume.";
  if ((e as { code?: string })?.code === "resource-exhausted") return "The free plan's daily limit is used up. Try again after 1:30 PM.";
  return m && m.length < 240 ? m : "Something went wrong. Try again.";
}

type Preview = {
  file: BackupFile;
  warnings: string[];
  from: "drive" | "file";
  now: Awaited<ReturnType<typeof currentCounts>> | "error" | null;
};
type Running = { label: string; detail?: string; progress?: number };

function stepText(s: BackupStep): string {
  switch (s.step) {
    case "drive":
      return "Connecting to Google Drive…";
    case "reading":
      return s.detail ? `Reading ${s.detail.collection.toLowerCase()} (${n(s.detail.reads)} reads)` : "Reading your data…";
    case "files":
      return "Making the JSON and Excel files…";
    case "upload":
      return "Saving to Google Drive…";
    case "tidy":
      return "Removing old backups…";
  }
}

/** Backup and restore (S5, BK_d, BP_m, RS_m, RS_d). Backups go to the owner's own Google Drive; no server. */
export default function BackupPage() {
  const { base, refresh } = useOwner();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const [list, setList] = useState<BackupListItem[] | "connect" | "error" | null>(() => (cachedDriveToken() ? null : "connect"));
  const [preview, setPreview] = useState<Preview | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const [job, setJob] = useState<RestoreJob | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [askFull, setAskFull] = useState<{ reads: number; resolve: (ok: boolean) => void } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const state = backupState(base);

  const loadList = useCallback(
    (token: string | null) =>
      (token ? listBackups(token, base.bid) : Promise.reject(new DriveError("needs-access")))
        .then(setList)
        .catch((e) => setList(e instanceof DriveError && (e.code === "needs-access" || e.code === "no-scope") ? "connect" : "error")),
    [base.bid],
  );

  useEffect(() => {
    const t = cachedDriveToken();
    if (t) void loadList(t);
    void loadRestoreJob(base.bid).then((j) => setJob(j ?? null)).catch(() => undefined);
  }, [base.bid, loadList]);

  const confirmFull = (reads: number) => new Promise<boolean>((resolve) => setAskFull({ reads, resolve }));

  const backUp = async () => {
    setRunning({ label: "Backing up…" });
    try {
      const r = await runBackup(state, { kind: "manual", interactive: true, confirmFull, onStep: (s) => setRunning({ label: "Backing up…", detail: stepText(s) }) });
      toast.success(`Backup saved to Google Drive (${n(r.file.reads)} reads${r.deleted ? `, ${r.deleted} old files removed` : ""}).`);
      refresh();
      void loadList(cachedDriveToken());
    } catch (e) {
      if (!(e instanceof BackupCancelled)) toast.error(errorText(e));
    } finally {
      setRunning(null);
    }
  };

  const download = async (what: "json" | "xlsx") => {
    setRunning({ label: what === "json" ? "Making the backup file…" : "Making the Excel file…" });
    try {
      await runBackup(state, { kind: "manual", interactive: false, target: "device", files: [what], confirmFull, onStep: (s) => setRunning((r) => ({ label: r?.label ?? "", detail: stepText(s) })) });
      toast.success("Saved to this device (Downloads).");
    } catch (e) {
      if (!(e instanceof BackupCancelled)) toast.error(errorText(e));
    } finally {
      setRunning(null);
    }
  };

  const toggleOnOpen = async (v: boolean) => {
    try {
      await updateDoc(doc(db, "businesses", base.bid), { backupOnOpen: v });
      refresh();
    } catch {
      toast.error("Could not save. Check your connection.");
    }
  };

  const showPreview = (file: BackupFile, warnings: string[], from: Preview["from"]) => {
    setPreview({ file, warnings, from, now: null });
    currentCounts(base.bid, new Date(file.takenAt))
      .then((now) => setPreview((p) => (p && p.file === file ? { ...p, now } : p)))
      .catch(() => setPreview((p) => (p && p.file === file ? { ...p, now: "error" } : p)));
  };

  const openDrive = async (item: BackupListItem) => {
    if (!item.json) return toast.error("This backup has no JSON file.");
    setOpening(item.backupId);
    try {
      const token = await driveToken(true);
      const r = await fetchBackup(token, item.json.id);
      if (r.file.businessId !== base.bid) throw new Error("This file is of another business.");
      showPreview(r.file, r.warnings, "drive");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setOpening(null);
    }
  };

  const openFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) return toast.error("This file is too large to be a DoorDelee backup.");
    try {
      const r = await parseBackupBytes(await f.arrayBuffer());
      showPreview(r.file, r.warnings, "file");
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const onRestoreStep = (s: RestoreStep) => {
    if (s.step === "safety") setRunning({ label: "Saving a backup of your current data first…", detail: s.backup ? stepText(s.backup) : undefined });
    else if (s.step === "plan") setRunning({ label: "Working out the changes…" });
    else if (s.step === "write") setRunning({ label: "Restoring…", detail: `Step ${s.done + 1} of ${s.total}`, progress: s.done / Math.max(1, s.total) });
  };

  const afterRestore = (p: Promise<RestoreJob>) =>
    p
      .then((j) => {
        toast.success(`Restore finished: ${n(j.writes)} records written${j.duesFixed ? `, dues of ${j.duesFixed} customers recalculated` : ""}.`);
        setJob(null);
        setPreview(null);
        refresh();
      })
      .catch(async (e) => {
        if (e instanceof RestorePaused) toast.message(`Paused after ${n(e.job.writesToday)} writes to stay inside the free plan's daily limit. Tap Resume tomorrow.`);
        else toast.error(errorText(e));
        setJob((await loadRestoreJob(base.bid)) ?? null);
      })
      .finally(() => setRunning(null));

  const restore = () => {
    if (!preview) return;
    setConfirmRestore(false);
    setRunning({ label: "Starting the restore…" });
    void afterRestore(startRestore(state, preview.file, onRestoreStep));
  };
  const resume = () => {
    setRunning({ label: "Restoring…" });
    void afterRestore(continueRestore(base.bid, onRestoreStep));
  };

  // ---------- Pieces ----------
  const stale = backupStale(base);
  const days = base.backup.lastAt ? differenceInCalendarDays(new Date(), base.backup.lastAt) : null;
  const warning = stale && !base.demo && (
    <NoticeBanner>
      {base.backup.lastAt ? `Last backup was ${when(base.backup.lastAt)}, ${days === 1 ? "1 day" : `${days} days`} ago. Back up now.` : "No backup yet. Back up now to keep a copy in your own Google Drive."}
    </NoticeBanner>
  );

  const progress = running && (
    <section className={card} aria-live="polite">
      <p className="text-label font-semibold">{running.label}</p>
      {running.detail && <p className="text-caption text-muted-foreground">{running.detail}</p>}
      <ProgressBar value={running.progress ?? 0.1} label={running.label} />
      <p className="text-meta text-muted-foreground">Keep this page open until it finishes.</p>
    </section>
  );

  const paused = job && !running && (
    <NoticeBanner
      action={
        <div className="flex gap-2">
          <Button size="sm" onClick={resume}>Resume</Button>
          <Button size="sm" variant="outline" onClick={() => void abandonRestore(base.bid).then(() => setJob(null))}>Stop</Button>
        </div>
      }
    >
      A restore of the backup from {when(job.source.takenAt)} stopped at step {job.next + 1} of {job.total}. Resume carries on where it stopped.
    </NoticeBanner>
  );

  const backupCard = (
    <section className={card}>
      <div className="flex gap-3">
        <Cloud className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 className="text-row font-semibold">Synced to the cloud</h2>
          <p className="text-caption text-muted-foreground">Every change saves as you go. A new phone or laptop with your login gets all your data.</p>
        </div>
      </div>
      <Button block onClick={() => void backUp()} disabled={!!running || base.demo}>
        <CloudUpload aria-hidden />
        Back up now
      </Button>
      <p className="text-meta text-muted-foreground">
        {base.demo
          ? "Sample data is not backed up."
          : `Saves a copy to your Google Drive, folder “${FOLDER_NAME}”.${base.backup.lastAt ? ` Last backup: ${when(base.backup.lastAt)}${base.backup.lastReads ? ` (${n(base.backup.lastReads)} reads)` : ""}.` : ""}`}
      </p>
    </section>
  );

  const autoCard = (
    <section className={card}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-row font-semibold">Back up on open</h2>
          <p className="text-caption text-muted-foreground">Automatic, once a day: the first time you open DoorDelee</p>
        </div>
        <Toggle checked={base.backup.onOpen} onChange={(v) => void toggleOnOpen(v)} label="Back up on open" />
      </div>
      <p className="text-caption text-muted-foreground">Keeps the last 30 daily backups and one a month for 12 months.</p>
    </section>
  );

  const copyCard = (
    <section className={card}>
      <div>
        <h2 className="text-row font-semibold">Keep your own copy</h2>
        <p className="text-caption text-muted-foreground">Save a file to this phone or computer</p>
      </div>
      <Button variant="outline" block onClick={() => void download("xlsx")} disabled={!!running || base.demo}>
        <Download aria-hidden />
        Download Excel
      </Button>
      <Button variant="outline" block onClick={() => void download("json")} disabled={!!running || base.demo}>
        <FileText aria-hidden />
        Download full backup (JSON)
      </Button>
      <Button variant="outline" block onClick={() => fileInput.current?.click()} disabled={!!running || base.demo}>
        <Upload aria-hidden />
        Restore from a backup file
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.gz,application/json,application/gzip"
        className="hidden"
        onChange={(e) => {
          void openFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </section>
  );

  const tagOf = (b: BackupListItem) => {
    if (b.kind === "safety") return "Before restore";
    if (differenceInCalendarDays(new Date(), new Date(b.takenAt)) > 30) return "Monthly";
    return b.kind === "auto" ? "Automatic" : "Manual";
  };
  const listCard = (
    <section className={card} aria-label="Backups">
      <h2 className="border-b border-border pb-2 text-row font-semibold">Backups</h2>
      {list === null && <p className="text-caption text-muted-foreground">Loading…</p>}
      {list === "connect" && (
        <>
          <p className="text-caption text-muted-foreground">Allow Google Drive access to see your backups.</p>
          <Button variant="outline" onClick={() => void driveToken(true).then((t) => loadList(t)).catch((e) => toast.error(errorText(e)))}>
            Connect Google Drive
          </Button>
        </>
      )}
      {list === "error" && (
        <>
          <p className="text-caption text-muted-foreground">Could not load your backups.</p>
          <Button variant="outline" onClick={() => void loadList(cachedDriveToken())}>Try again</Button>
        </>
      )}
      {Array.isArray(list) && list.length === 0 && <p className="text-caption text-muted-foreground">No backups yet.</p>}
      {Array.isArray(list) && list.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {list.map((b) => (
            <BackupRow
              key={b.backupId}
              when={when(b.takenAt)}
              tag={tagOf(b)}
              summary={b.counts ? `${n(b.counts.customers)} customers · ${n(b.counts.deliveries)} deliveries · ${n(b.counts.bills)} bills` : "Details in the preview"}
              onPreview={() => void openDrive(b)}
              busy={opening === b.backupId}
              selected={preview?.file.backupId === b.backupId}
            />
          ))}
        </ul>
      )}
    </section>
  );

  const previewPanels = preview && <PreviewPanels preview={preview} bid={base.bid} desktop={desktop} running={!!running || !!job} onRestore={() => setConfirmRestore(true)} onBack={() => setPreview(null)} />;

  const dialogs = (
    <>
      {preview && (
        <TypedConfirmSheet
          open={confirmRestore}
          onOpenChange={setConfirmRestore}
          title="Restore this backup?"
          lead={`Your data goes back to the backup from ${when(preview.file.takenAt)}.`}
          body={
            <div className="flex flex-col gap-2">
              <p>We will first save a backup of your current data, so you can undo the restore.</p>
              <p>Records added since the backup stay. Money records (bills, payments) are never deleted or changed.</p>
            </div>
          }
          word="RESTORE"
          actionLabel="Restore"
          onConfirm={restore}
        />
      )}
      <ConfirmDialog
        open={!!askFull}
        onOpenChange={(o) => {
          if (!o && askFull) {
            askFull.resolve(false);
            setAskFull(null);
          }
        }}
        title="Read everything once?"
        body={`This backup reads every record once: about ${n(askFull?.reads ?? 0)} of today's 50,000 free reads, shared by all vendors. Later backups read only what changed.`}
        confirmLabel="Back up"
        onConfirm={() => {
          askFull?.resolve(true);
          setAskFull(null);
        }}
      />
    </>
  );

  const back = (to: () => void, title: string, sub: ReactNode) => (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={to}><ArrowLeft /></Button>
      <div>
        <h1 className="font-display text-heading">{title}</h1>
        <p className="text-caption text-muted-foreground">{sub}</p>
      </div>
    </header>
  );

  // Phone: the preview is its own screen (BP_m).
  if (!desktop && preview) {
    return (
      <>
        {back(() => setPreview(null), "Preview backup", when(preview.file.takenAt))}
        {progress}
        {paused}
        {previewPanels}
        {dialogs}
      </>
    );
  }

  if (desktop) {
    return (
      <>
        <header className="flex items-center gap-3">
          <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
          <div>
            <h1 className="font-display text-display">Backup and restore</h1>
            <p className="text-body text-muted-foreground">{base.backup.lastAt ? `Last backup: ${when(base.backup.lastAt)}` : "No backup yet"}</p>
          </div>
        </header>
        <div className="grid items-start gap-5 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            {warning}
            {paused}
            {progress}
            {backupCard}
            {autoCard}
            {copyCard}
          </div>
          <div className="flex flex-col gap-5">
            {listCard}
            {previewPanels}
          </div>
        </div>
        {dialogs}
      </>
    );
  }

  return (
    <>
      {back(() => navigate(`/o/${base.bid}/settings`), "Backup and restore", "Settings")}
      {warning}
      {paused}
      {progress}
      {backupCard}
      {autoCard}
      {listCard}
      {copyCard}
      {dialogs}
    </>
  );
}

function PreviewPanels({ preview, bid, desktop, running, onRestore, onBack }: { preview: Preview; bid: string; desktop: boolean; running: boolean; onRestore: () => void; onBack: () => void }) {
  const f = preview.file;
  const c = backupCounts(f);
  const now = preview.now;
  const other = f.businessId !== bid;
  const nowReady = now && now !== "error";
  const blocked = other && (!nowReady || now.customers > 0 || now.ledger > 0);
  const restorable = Object.entries(f.collections)
    .filter(([k]) => !["members", "joinRequests", "paymentClaims", "complaints", "oneTimeOrders"].includes(k))
    .reduce((s, [, v]) => s + Object.keys(v).length, 0);
  const customers = Object.values(f.collections.customers ?? {}).filter((x) => x.status !== "removed");
  const areaName = (id: unknown) => (typeof id === "string" ? String(f.collections.areas?.[id]?.name ?? "") : "");
  const row = (label: string, value: ReactNode) => (
    <li className="flex items-start justify-between gap-4 py-2.5">
      <span className="text-body">{label}</span>
      <span className="text-right text-body">{value}</span>
    </li>
  );
  return (
    <>
      <section className={card} aria-label="Backup contents">
        <h2 className="text-section font-bold">Backup of {when(f.takenAt)}</h2>
        <div className="grid grid-cols-3 gap-2">
          <CountTile value={c.customers} label="Customers" />
          <CountTile value={c.deliveries} label="Deliveries" />
          <CountTile value={c.bills} label="Bills" />
          <CountTile value={c.payments} label="Payments" />
          <CountTile value={c.items} label="Items" />
          <CountTile value={c.areas} label="Areas" />
        </div>
        {preview.from === "file" && <p className="text-meta text-muted-foreground">From a file{f.businessName ? ` of ${f.businessName}` : ""}.</p>}
      </section>
      {other && (
        <NoticeBanner>
          This backup is of another business{f.businessName ? ` (${f.businessName})` : ""}. It can only go into a business with no customers or money records yet, so two vendors' data never mix.
        </NoticeBanner>
      )}
      {preview.warnings.length > 0 && <NoticeBanner tone="info">{preview.warnings.slice(0, 3).join(" ")}</NoticeBanner>}
      <section className={card} aria-label="What changes if you restore">
        <h2 className="text-section font-bold">What changes if you restore</h2>
        {now === null && <p className="text-caption text-muted-foreground">Checking your current data…</p>}
        {now === "error" && <p className="text-caption text-muted-foreground">Could not check your current data (needs a connection).</p>}
        {nowReady && (
          <ul className="flex flex-col divide-y divide-border">
            {row("Customers added since", `${n(Math.max(0, now.customers - c.customers))} stay`)}
            {row("Payments and bills since", `${n(now.moneySince)} stay`)}
            {row("Deliveries marked since", `${n(now.markedSince)}`)}
          </ul>
        )}
        <p className="text-caption text-muted-foreground">
          Records changed or deleted since the backup go back to it, including delivery marks on its days. We back up your current data first, so you can undo this.
        </p>
        <p className="text-meta text-muted-foreground">
          Writes at most {n(restorable)} records (only what differs){restorable > RESTORE_WRITES_PER_DAY ? `; above ${n(RESTORE_WRITES_PER_DAY)} a day it pauses and you resume the next day` : ""}.
        </p>
      </section>
      {!desktop && (
        <section className={card} aria-label="Customers in this backup">
          <div>
            <h2 className="text-section font-bold">Customers in this backup</h2>
            <p className="text-caption text-muted-foreground">Showing {Math.min(3, customers.length)} of {n(customers.length)}</p>
          </div>
          <ul className="flex flex-col divide-y divide-border">
            {customers.slice(0, 3).map((x, i) => (
              <li key={i} className="flex items-start justify-between gap-4 py-3">
                <span className="text-body">{String(x.name ?? "")}</span>
                <span className="text-right text-body">{[areaName(x.areaId), x.flat ?? x.houseNo].filter(Boolean).map(String).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Button variant="outline" block className="border-border bg-surface text-danger" onClick={onRestore} disabled={running || blocked}>
        <History aria-hidden />
        Restore this backup
      </Button>
      {!desktop && <Button variant="outline" block onClick={onBack}>Back</Button>}
    </>
  );
}
