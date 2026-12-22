import { backupCounts, RESTORE_WRITES_PER_DAY, type BackupFile } from "@doordelee/shared";
import { differenceInCalendarDays } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Cloud, CloudUpload, Download, FileText, History, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import i18n from "i18next";
import { useTranslation } from "react-i18next";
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
  if (m === "offline" || !navigator.onLine) return i18n.t("backup:err.offline");
  if ((e as { code?: string })?.code === "permission-denied") return i18n.t("backup:err.denied");
  if ((e as { code?: string })?.code === "resource-exhausted") return i18n.t("backup:err.exhausted");
  return m && m.length < 240 ? m : i18n.t("backup:err.generic");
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
      return i18n.t("backup:step.drive");
    case "reading":
      return s.detail ? i18n.t("backup:step.readingOf", { what: s.detail.collection.toLowerCase(), reads: n(s.detail.reads) }) : i18n.t("backup:step.reading");
    case "files":
      return i18n.t("backup:step.files");
    case "upload":
      return i18n.t("backup:step.upload");
    case "tidy":
      return i18n.t("backup:step.tidy");
  }
}

/** Backup and restore (S5, BK_d, BP_m, RS_m, RS_d). Backups go to the owner's own Google Drive; no server. */
export default function BackupPage() {
  const { t } = useTranslation(["backup", "common"]);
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
    setRunning({ label: t("backingUp") });
    try {
      const r = await runBackup(state, { kind: "manual", interactive: true, confirmFull, onStep: (s) => setRunning({ label: t("backingUp"), detail: stepText(s) }) });
      toast.success(r.deleted ? t("saved.withDeleted", { reads: n(r.file.reads), count: r.deleted }) : t("saved.plain", { reads: n(r.file.reads) }));
      refresh();
      void loadList(cachedDriveToken());
    } catch (e) {
      if (!(e instanceof BackupCancelled)) toast.error(errorText(e));
    } finally {
      setRunning(null);
    }
  };

  const download = async (what: "json" | "xlsx") => {
    setRunning({ label: what === "json" ? t("making.json") : t("making.xlsx") });
    try {
      await runBackup(state, { kind: "manual", interactive: false, target: "device", files: [what], confirmFull, onStep: (s) => setRunning((r) => ({ label: r?.label ?? "", detail: stepText(s) })) });
      toast.success(t("savedDevice"));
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
      toast.error(t("saveFailed"));
    }
  };

  const showPreview = (file: BackupFile, warnings: string[], from: Preview["from"]) => {
    setPreview({ file, warnings, from, now: null });
    currentCounts(base.bid, new Date(file.takenAt))
      .then((now) => setPreview((p) => (p && p.file === file ? { ...p, now } : p)))
      .catch(() => setPreview((p) => (p && p.file === file ? { ...p, now: "error" } : p)));
  };

  const openDrive = async (item: BackupListItem) => {
    if (!item.json) return toast.error(t("noJson"));
    setOpening(item.backupId);
    try {
      const token = await driveToken(true);
      const r = await fetchBackup(token, item.json.id);
      if (r.file.businessId !== base.bid) throw new Error(t("otherBusiness"));
      showPreview(r.file, r.warnings, "drive");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setOpening(null);
    }
  };

  const openFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) return toast.error(t("tooLarge"));
    try {
      const r = await parseBackupBytes(await f.arrayBuffer());
      showPreview(r.file, r.warnings, "file");
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const onRestoreStep = (s: RestoreStep) => {
    if (s.step === "safety") setRunning({ label: t("restore.safety"), detail: s.backup ? stepText(s.backup) : undefined });
    else if (s.step === "plan") setRunning({ label: t("restore.plan") });
    else if (s.step === "write") setRunning({ label: t("restore.restoring"), detail: t("restore.step", { n: s.done + 1, total: s.total }), progress: s.done / Math.max(1, s.total) });
  };

  const afterRestore = (p: Promise<RestoreJob>) =>
    p
      .then((j) => {
        toast.success(j.duesFixed ? t("restore.finishedDues", { writes: n(j.writes), count: j.duesFixed }) : t("restore.finished", { writes: n(j.writes) }));
        setJob(null);
        setPreview(null);
        refresh();
      })
      .catch(async (e) => {
        if (e instanceof RestorePaused) toast.message(t("restore.pausedToast", { writes: n(e.job.writesToday) }));
        else toast.error(errorText(e));
        setJob((await loadRestoreJob(base.bid)) ?? null);
      })
      .finally(() => setRunning(null));

  const restore = () => {
    if (!preview) return;
    setConfirmRestore(false);
    setRunning({ label: t("restore.starting") });
    void afterRestore(startRestore(state, preview.file, onRestoreStep));
  };
  const resume = () => {
    setRunning({ label: t("restore.restoring") });
    void afterRestore(continueRestore(base.bid, onRestoreStep));
  };

  // ---------- Pieces ----------
  const stale = backupStale(base);
  const days = base.backup.lastAt ? differenceInCalendarDays(new Date(), base.backup.lastAt) : null;
  const warning = stale && !base.demo && (
    <NoticeBanner>
      {base.backup.lastAt ? t("stale", { when: when(base.backup.lastAt), count: days ?? 0 }) : t("noBackupWarn")}
    </NoticeBanner>
  );

  const progress = running && (
    <section className={card} aria-live="polite">
      <p className="text-label font-semibold">{running.label}</p>
      {running.detail && <p className="text-caption text-muted-foreground">{running.detail}</p>}
      <ProgressBar value={running.progress ?? 0.1} label={running.label} />
      <p className="text-meta text-muted-foreground">{t("keepOpen")}</p>
    </section>
  );

  const paused = job && !running && (
    <NoticeBanner
      action={
        <div className="flex gap-2">
          <Button size="sm" onClick={resume}>{t("restore.resume")}</Button>
          <Button size="sm" variant="outline" onClick={() => void abandonRestore(base.bid).then(() => setJob(null))}>{t("restore.stop")}</Button>
        </div>
      }
    >
      {t("restore.stopped", { when: when(job.source.takenAt), n: job.next + 1, total: job.total })}
    </NoticeBanner>
  );

  const backupCard = (
    <section className={card}>
      <div className="flex gap-3">
        <Cloud className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 className="text-row font-semibold">{t("cloud.title")}</h2>
          <p className="text-caption text-muted-foreground">{t("cloud.body")}</p>
        </div>
      </div>
      <Button block onClick={() => void backUp()} disabled={!!running || base.demo}>
        <CloudUpload aria-hidden />
        {t("backUpNow")}
      </Button>
      <p className="text-meta text-muted-foreground">
        {base.demo
          ? t("cloud.demo")
          : `${t("cloud.saves", { folder: FOLDER_NAME })}${base.backup.lastAt ? ` ${base.backup.lastReads ? t("cloud.lastReads", { when: when(base.backup.lastAt), reads: n(base.backup.lastReads) }) : t("cloud.last", { when: when(base.backup.lastAt) })}` : ""}`}
      </p>
    </section>
  );

  const autoCard = (
    <section className={card}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-row font-semibold">{t("onOpen.title")}</h2>
          <p className="text-caption text-muted-foreground">{t("onOpen.body")}</p>
        </div>
        <Toggle checked={base.backup.onOpen} onChange={(v) => void toggleOnOpen(v)} label={t("onOpen.title")} />
      </div>
      <p className="text-caption text-muted-foreground">{t("onOpen.keeps")}</p>
    </section>
  );

  const copyCard = (
    <section className={card}>
      <div>
        <h2 className="text-row font-semibold">{t("copy.title")}</h2>
        <p className="text-caption text-muted-foreground">{t("copy.body")}</p>
      </div>
      <Button variant="outline" block onClick={() => void download("xlsx")} disabled={!!running || base.demo}>
        <Download aria-hidden />
        {t("copy.excel")}
      </Button>
      <Button variant="outline" block onClick={() => void download("json")} disabled={!!running || base.demo}>
        <FileText aria-hidden />
        {t("copy.json")}
      </Button>
      <Button variant="outline" block onClick={() => fileInput.current?.click()} disabled={!!running || base.demo}>
        <Upload aria-hidden />
        {t("copy.restoreFile")}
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
    if (b.kind === "safety") return t("tag.safety");
    if (differenceInCalendarDays(new Date(), new Date(b.takenAt)) > 30) return t("tag.monthly");
    return b.kind === "auto" ? t("tag.auto") : t("tag.manual");
  };
  const listCard = (
    <section className={card} aria-label={t("list.title")}>
      <h2 className="border-b border-border pb-2 text-row font-semibold">{t("list.title")}</h2>
      {list === null && <p className="text-caption text-muted-foreground">{t("loading")}</p>}
      {list === "connect" && (
        <>
          <p className="text-caption text-muted-foreground">{t("list.allow")}</p>
          <Button variant="outline" onClick={() => void driveToken(true).then((t) => loadList(t)).catch((e) => toast.error(errorText(e)))}>
            {t("list.connect")}
          </Button>
        </>
      )}
      {list === "error" && (
        <>
          <p className="text-caption text-muted-foreground">{t("list.loadError")}</p>
          <Button variant="outline" onClick={() => void loadList(cachedDriveToken())}>{t("tryAgain")}</Button>
        </>
      )}
      {Array.isArray(list) && list.length === 0 && <p className="text-caption text-muted-foreground">{t("list.none")}</p>}
      {Array.isArray(list) && list.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {list.map((b) => (
            <BackupRow
              key={b.backupId}
              when={when(b.takenAt)}
              tag={tagOf(b)}
              summary={b.counts ? t("list.summary", { customers: n(b.counts.customers), deliveries: n(b.counts.deliveries), bills: n(b.counts.bills) }) : t("list.details")}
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
          title={t("confirm.title")}
          lead={t("confirm.lead", { when: when(preview.file.takenAt) })}
          body={
            <div className="flex flex-col gap-2">
              <p>{t("confirm.first")}</p>
              <p>{t("confirm.stay")}</p>
            </div>
          }
          word="RESTORE"
          actionLabel={t("confirm.action")}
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
        title={t("full.title")}
        body={t("full.body", { reads: n(askFull?.reads ?? 0) })}
        confirmLabel={t("full.confirm")}
        onConfirm={() => {
          askFull?.resolve(true);
          setAskFull(null);
        }}
      />
    </>
  );

  const back = (to: () => void, title: string, sub: ReactNode) => (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={to}><ArrowLeft /></Button>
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
        {back(() => setPreview(null), t("preview.title"), when(preview.file.takenAt))}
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
          <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
          <div>
            <h1 className="font-display text-display">{t("title")}</h1>
            <p className="text-body text-muted-foreground">{base.backup.lastAt ? t("cloud.lastShort", { when: when(base.backup.lastAt) }) : t("none")}</p>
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
      {back(() => navigate(`/o/${base.bid}/settings`), t("title"), t("settings"))}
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
  const { t } = useTranslation(["backup", "common"]);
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
      <section className={card} aria-label={t("preview.contents")}>
        <h2 className="text-section font-bold">{t("preview.backupOf", { when: when(f.takenAt) })}</h2>
        <div className="grid grid-cols-3 gap-2">
          <CountTile value={c.customers} label={t("preview.customers")} />
          <CountTile value={c.deliveries} label={t("preview.deliveries")} />
          <CountTile value={c.bills} label={t("preview.bills")} />
          <CountTile value={c.payments} label={t("preview.payments")} />
          <CountTile value={c.items} label={t("preview.items")} />
          <CountTile value={c.areas} label={t("preview.areas")} />
        </div>
        {preview.from === "file" && <p className="text-meta text-muted-foreground">{f.businessName ? t("preview.fromFileOf", { name: f.businessName }) : t("preview.fromFile")}</p>}
      </section>
      {other && (
        <NoticeBanner>
          {t("preview.other", { name: f.businessName ? ` (${f.businessName})` : "" })}
        </NoticeBanner>
      )}
      {preview.warnings.length > 0 && <NoticeBanner tone="info">{preview.warnings.slice(0, 3).join(" ")}</NoticeBanner>}
      <section className={card} aria-label={t("preview.changes")}>
        <h2 className="text-section font-bold">{t("preview.changes")}</h2>
        {now === null && <p className="text-caption text-muted-foreground">{t("preview.checking")}</p>}
        {now === "error" && <p className="text-caption text-muted-foreground">{t("preview.checkFailed")}</p>}
        {nowReady && (
          <ul className="flex flex-col divide-y divide-border">
            {row(t("preview.custSince"), t("preview.stay", { n: n(Math.max(0, now.customers - c.customers)) }))}
            {row(t("preview.moneySince"), t("preview.stay", { n: n(now.moneySince) }))}
            {row(t("preview.marksSince"), `${n(now.markedSince)}`)}
          </ul>
        )}
        <p className="text-caption text-muted-foreground">
          {t("preview.revert")}
        </p>
        <p className="text-meta text-muted-foreground">
          {restorable > RESTORE_WRITES_PER_DAY ? t("preview.writesPause", { n: n(restorable), limit: n(RESTORE_WRITES_PER_DAY) }) : t("preview.writes", { n: n(restorable) })}
        </p>
      </section>
      {!desktop && (
        <section className={card} aria-label={t("preview.custIn")}>
          <div>
            <h2 className="text-section font-bold">{t("preview.custIn")}</h2>
            <p className="text-caption text-muted-foreground">{t("preview.showing", { shown: Math.min(3, customers.length), total: n(customers.length) })}</p>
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
        {t("preview.restore")}
      </Button>
      {!desktop && <Button variant="outline" block onClick={onBack}>{t("common:back")}</Button>}
    </>
  );
}
