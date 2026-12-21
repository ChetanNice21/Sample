import { CalendarOff, ChevronRight, Tags } from "lucide-react";
import { Link } from "react-router";
import { useOwner } from "@/features/owner/owner-context";

/** Settings (S1, partial): only the screens built so far are listed. The rest of S1 arrives in later steps. */
export default function SettingsPage() {
  const { base } = useOwner();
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
          <Link to="holidays" className="flex items-center gap-3 p-4">
            <CalendarOff className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">Holidays and stock</span>
              <span className="block text-caption text-muted-foreground">No-delivery days, out of stock today</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      </ul>
      <p className="text-caption text-muted-foreground">Staff, backup and the rest of settings arrive in later steps.</p>
    </>
  );
}
