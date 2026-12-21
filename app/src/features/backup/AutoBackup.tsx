import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { NoticeBanner } from "@/components/app/NoticeBanner";
import { Button } from "@/components/ui/button";
import type { OwnerBase } from "@/features/owner/owner-context";
import { cachedDriveToken, DriveError, driveErrorText } from "./drive";
import { BackupCancelled, backupRunning, runBackup } from "./run";
import { backupDue, backupState } from "./status";

/** Businesses tried this session, so a refresh of the shell never starts a second automatic backup. */
const tried = new Set<string>();

/**
 * "Back up on open" (free alternative to a nightly server backup): once a day, the first time the owner opens the
 * app, back up quietly when Google Drive access from the last hour is still there; otherwise show a one-tap banner
 * (the Google popup needs a tap).
 */
export function AutoBackup({ base, refresh }: { base: OwnerBase; refresh: () => void }) {
  const navigate = useNavigate();
  const [due, setDue] = useState(false);
  const [busy, setBusy] = useState(false);
  const isDue = backupDue(base);

  useEffect(() => {
    if (!isDue || tried.has(base.bid) || !navigator.onLine) return;
    tried.add(base.bid);
    if (!cachedDriveToken()) {
      void Promise.resolve().then(() => setDue(true));
      return;
    }
    runBackup(backupState(base), { kind: "auto", interactive: false })
      .then(() => {
        toast.success("Backed up to Google Drive.");
        refresh();
      })
      .catch((e) => {
        if (e instanceof BackupCancelled || e instanceof DriveError) setDue(true);
        else console.error("auto backup", e);
      });
    // Only when the business or its due state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.bid, isDue]);

  if (!due || !isDue) return null;
  const now = async () => {
    if (backupRunning()) return;
    setBusy(true);
    try {
      await runBackup(backupState(base), { kind: "auto", interactive: true });
      toast.success("Backed up to Google Drive.");
      setDue(false);
      refresh();
    } catch (e) {
      if (e instanceof BackupCancelled) navigate(`/o/${base.bid}/settings/backup`);
      else toast.error(e instanceof DriveError ? driveErrorText(e) : "Backup failed. Try again from Settings > Backup and restore.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <NoticeBanner
      action={
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void now()} disabled={busy}>{busy ? "Backing up…" : "Back up now"}</Button>
          <Button size="sm" variant="outline" onClick={() => setDue(false)}>Later</Button>
        </div>
      }
    >
      Daily backup is due. It saves a copy to your Google Drive.
    </NoticeBanner>
  );
}
