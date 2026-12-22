import { format } from "@/i18n/date";
import { AlertTriangle, CalendarOff, ChevronRight, CloudUpload, FileSpreadsheet, History, Tags, TrendingUp, Truck } from "lucide-react";
import { Link } from "react-router";
import { backupStale } from "@/features/backup/status";
import { useOwner } from "@/features/owner/owner-context";

/** Settings (S1, partial): only the screens built so far are listed. The rest of S1 arrives in later steps. */
export default function SettingsPage() {
  const { base } = useOwner();
  const stale = !base.demo && backupStale(base);
  const last = base.backup.lastAt ? `Last backup: ${format(base.backup.lastAt, "d MMM, h:mm a")}` : "No backup yet";
  return (
    <>
      <header>
        <p className="text-label font-semibold text-muted-foreground">{base.name}</p>
        <h1 className="font-display text-heading">Settings</h1>
      </header>
      <ul className="flex flex-col divide-y divide-border rounded-[14px] border border-border bg-surface">
        <li>
          <Link to="rates" className="flex items-center gap-3 p-4">
            <Tags className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Items and rates</span>
              <span className="block text-caption text-muted-foreground">Rate changes, Sunday or day-specific rates, rate history</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="profit" className="flex items-center gap-3 p-4">
            <TrendingUp className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Purchase cost and profit</span>
              <span className="block text-caption text-muted-foreground">Optional: what you pay per item, estimated profit</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="holidays" className="flex items-center gap-3 p-4">
            <CalendarOff className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Holidays and stock</span>
              <span className="block text-caption text-muted-foreground">No-delivery days, out of stock today</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="helpers" className="flex items-center gap-3 p-4">
            <Truck className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Helpers and routes</span>
              <span className="block text-caption text-muted-foreground">Assign and reorder routes, invite a helper, take a route over for the day</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="../history" className="flex items-center gap-3 p-4">
            <History className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Change history</span>
              <span className="block text-caption text-muted-foreground">Who marked what, and when</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="export" className="flex items-center gap-3 p-4">
            <FileSpreadsheet className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Export data</span>
              <span className="block text-caption text-muted-foreground">Customers, deliveries, bills and payments as CSV or Excel</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="backup" className="flex items-center gap-3 p-4">
            <CloudUpload className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Backup and restore</span>
              <span className={stale ? "flex items-center gap-1 text-caption font-semibold text-warn" : "block text-caption text-muted-foreground"}>
                {stale && <AlertTriangle className="size-4" aria-hidden />}
                {base.demo ? "Sample data is not backed up" : last}
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      </ul>
      <p className="text-caption text-muted-foreground">The rest of settings arrive in later steps.</p>
    </>
  );
}
