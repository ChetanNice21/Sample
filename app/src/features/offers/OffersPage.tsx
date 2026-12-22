import { offerStatus, type OfferAudience, type OfferStatus } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { Megaphone, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { loadOwnerOffers, offerCounts, type OfferRow } from "./data";
import type { QueryDocumentSnapshot } from "firebase/firestore";

const FILTERS: { value: "all" | OfferStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "scheduled", label: "Scheduled" },
  { value: "expired", label: "Expired" },
];

const audienceLabel = (a: OfferAudience, reach: number) => (a.kind === "all" ? "all customers" : `${reach} customer${reach === 1 ? "" : "s"}`);
const nice = (d: string) => format(parseISO(d), "d MMM");

/** One offer with its results. Counts are two small queries over the per-customer view docs, skipped while scheduled. */
function OfferCard({ o, bid, now }: { o: OfferRow; bid: string; now: Date }) {
  const status = offerStatus(o, now);
  const [counts, setCounts] = useState<{ seen: number; ordered: number } | "error" | null>(null);
  useEffect(() => {
    if (status === "scheduled") return;
    let live = true;
    offerCounts(bid, o.id).then((c) => live && setCounts(c)).catch(() => live && setCounts("error"));
    return () => {
      live = false;
    };
  }, [bid, o.id, status]);
  const c = counts && counts !== "error" ? counts : null;
  const when = status === "scheduled" ? `${format(o.startsAt, "EEE d MMM, h:mm a")}` : status === "expired" ? `Ended ${nice(o.validTill)}` : `Till ${nice(o.validTill)}`;
  const pct = c && o.reach > 0 ? Math.min(100, Math.round((c.seen / o.reach) * 100)) : 0;
  return (
    <Link to={o.id} className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4 hover:bg-surface2/40">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-row font-bold">{o.title}</h2>
          <p className="text-caption text-muted-foreground">{when} · {audienceLabel(o.audience, o.reach)}</p>
        </div>
        {status === "scheduled" ? <StatusChip tone="warn">Scheduled</StatusChip> : status === "active" ? <StatusChip tone="success">Active</StatusChip> : <StatusChip tone="pending">Expired</StatusChip>}
      </div>
      <div className="grid grid-cols-[1.2fr_1fr] gap-2">
        <div className="rounded-[12px] bg-surface2 px-3 py-2.5">
          <p data-num className="font-display text-section leading-tight">{status === "scheduled" ? 0 : (c?.seen ?? "-")} of {o.reach}</p>
          <p className="text-meta text-muted-foreground">customers saw it</p>
        </div>
        <div className="rounded-[12px] bg-surface2 px-3 py-2.5">
          <p data-num className="font-display text-section leading-tight">{status === "scheduled" ? 0 : (c?.ordered ?? "-")}</p>
          <p className="text-meta text-muted-foreground">ordered</p>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface2" role="presentation"><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
    </Link>
  );
}

/** OFL_m / OFL_d: all offers with Active / Scheduled / Expired filters and seen / ordered counts. */
export default function OffersPage() {
  const { base } = useOwner();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const [rows, setRows] = useState<OfferRow[] | "error" | null>(null);
  const [last, setLast] = useState<QueryDocumentSnapshot | undefined>();
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState<"all" | OfferStatus>("all");
  const now = new Date();

  const load = useCallback(() => {
    loadOwnerOffers(base.bid).then((p) => { setRows(p.rows); setLast(p.last); setMore(p.more); }).catch(() => setRows("error"));
  }, [base.bid]);
  useEffect(load, [load]);
  const next = () => last && loadOwnerOffers(base.bid, last).then((p) => { setRows((r) => [...(Array.isArray(r) ? r : []), ...p.rows]); setLast(p.last); setMore(p.more); });

  const list = Array.isArray(rows) ? rows.filter((o) => filter === "all" || offerStatus(o, now) === filter) : [];
  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-heading leading-tight">{desktop ? "Offers and announcements" : "Offers"}</h1>
          <p className="text-caption text-muted-foreground">{desktop ? "See who saw each offer and who ordered" : "Seen and ordered"}</p>
        </div>
        <Button onClick={() => navigate("new")}><Plus aria-hidden /> New offer</Button>
      </header>
      <ChipGroup label="Filter">
        {FILTERS.map((f) => <Chip key={f.value} selected={filter === f.value} onClick={() => setFilter(f.value)}>{f.label}</Chip>)}
      </ChipGroup>
      {rows === null && <div className="h-40 animate-pulse rounded-[16px] bg-surface2" aria-busy aria-label="Loading offers" />}
      {rows === "error" && <EmptyState icon={Megaphone} title="Could not load offers" body="Check your connection and try again." action={<Button onClick={load}>Try again</Button>} />}
      {Array.isArray(rows) && list.length === 0 && (
        <EmptyState icon={Megaphone} title={rows.length === 0 ? "No offers yet" : "Nothing here"} body={rows.length === 0 ? "Tell your customers about a special. They see it on their home screen." : "No offers match this filter."} action={rows.length === 0 ? <Button onClick={() => navigate("new")}><Plus aria-hidden /> New offer</Button> : undefined} />
      )}
      <div className={cn("grid gap-3", desktop && "grid-cols-2 items-start gap-6")}>
        {list.map((o) => <OfferCard key={o.id} o={o} bid={base.bid} now={now} />)}
      </div>
      {more && <Button variant="outline" block onClick={() => void next()}>Show more</Button>}
    </>
  );
}
