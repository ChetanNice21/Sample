import type { OwnerBase } from "@/features/owner/owner-context";
import type { BackupState } from "./run";

/** The brief: warn when the last backup is older than 2 days. */
export const STALE_DAYS = 2;
/** "Back up on open" runs when the last backup is older than this. */
export const AUTO_AFTER_MS = 24 * 3600_000;

export const backupState = (base: OwnerBase): BackupState => ({ bid: base.bid, demo: base.demo, lastBackupId: base.backup.lastId, lastBackupFileId: base.backup.lastFileId });

export function backupStale(base: OwnerBase, now = new Date()): boolean {
  return !base.backup.lastAt || now.getTime() - base.backup.lastAt.getTime() > STALE_DAYS * 86400_000;
}

export function backupDue(base: OwnerBase, now = new Date()): boolean {
  return !base.demo && base.setupDone && base.backup.onOpen && (!base.backup.lastAt || now.getTime() - base.backup.lastAt.getTime() > AUTO_AFTER_MS);
}
