import { monthKey, monthsToClose, paymentStatus, today as todayKey, type PaymentStatus } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { format } from "@/i18n/date";
import { BarChart3, ChevronRight, Lock, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { EmptyState } from "@/components/app/EmptyState";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { loadCustomers, loadDuesList, loadFirstPage, type CustomerRow, type DuesFilter } from "@/features/customers/data";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { claimTime, usePendingClaims } from "./claims";
import { closeMonth, UnpricedError } from "./ledger";

/**
 * Billing: month close (each past month's charges become stored bills and ledger entries, once), and every customer
 * with what they owe. "Dues pending" and "Due 2+ months" are server queries over the cached dues on customer docs.
 */
export default function BillingPage() {
  const { base, refresh } = useOwner();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [more, setMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [filter, setFilter] = useState<"all" | DuesFilter>("all");
  const [tries, setTries] = useState(0);
  const [status, setStatus] = useState<"all" | PaymentStatus>("all");
  const [claimSize, setClaimSize] = useState(20);
  const claims = usePendingClaims(base.bid, claimSize);
  // Customers with an "I have paid" waiting (from the one claims listener, first page).
  const claimed = useMemo(() => new Set(claims.rows.map((c) => c.customerId)), [claims.rows]);
  const last = useRef<QueryDocumentSnapshot | undefined>(undefined);
  const month = monthKey(todayKey(base.tz));

  const load = useCallback(async (kind: "all" | DuesFilter, fresh = false) => {
    setState("loading");
    try {
      if (kind === "all") {
        const page = await loadFirstPage(base.bid, fresh);
        last.current = page.last;
        setRows(page.rows);
        setMore(page.more);
      } else {
        setRows(await loadDuesList(base.bid, kind, month));
        setMore(false);
      }
      setState("ready");
    } catch {
      setState("error");
    }
  }, [base.bid, month]);
  useEffect(() => {
    // One-off fetch when the filter changes; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(filter, tries > 0);
  }, [load, filter, tries]);

  const loadMore = async () => {
    const page = await loadCustomers(base.bid, last.current);
    last.current = page.last;
    setRows((r) => [...r, ...page.rows]);
    setMore(page.more);
  };

  const shown = rows.filter((c) => status === "all" || paymentStatus(c, claimed.has(c.id)) === status);
  const toClose = monthsToClose(base.closedThrough, base.firstMonth, month);
  const spot = (c: CustomerRow) => {
    const area = base.areas.find((a) => a.id === c.areaId);
    const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
    return [area?.name, c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? `House ${c.houseNo}` : ""].filter(Boolean).join(" · ");
  };

  return (
    <>
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-label font-semibold text-muted-foreground">{base.name} · {periodLabel(month)}</p>
          <h1 className="font-display text-heading">Billing</h1>
        </div>
        {!desktop && <Button size="icon" variant="outline" aria-label="Dashboard" onClick={() => navigate("../dashboard")}><BarChart3 /></Button>}
      </header>
      <PendingClaims claims={claims} onMore={() => setClaimSize((n) => n + 20)} />
      {base.closedThrough && <SendCard month={base.closedThrough} />}
      {toClose.length > 0 && <CloseMonthCard month={toClose[0]!} later={toClose.length - 1} onClosed={() => { refresh(); setTries((n) => n + 1); }} />}
      <ChipGroup label="Filter">
        <Chip selected={filter === "all"} onClick={() => setFilter("all")}>All customers</Chip>
        <Chip selected={filter === "dues"} onClick={() => setFilter("dues")}>Dues pending</Chip>
        <Chip selected={filter === "overdue"} onClick={() => setFilter("overdue")}>Due 2+ months</Chip>
      </ChipGroup>
      <ChipGroup label="Payment status">
        {(["all", "unpaid", "partial", "claimed", "paid"] as const).map((k) => (
          <Chip key={k} selected={status === k} onClick={() => setStatus(k)}>{k === "all" ? "Any status" : k === "claimed" ? "Claim pending" : k[0]!.toUpperCase() + k.slice(1)}</Chip>
        ))}
      </ChipGroup>
      {state === "loading" && <p className="text-muted-foreground" aria-busy>Loading customers…</p>}
      {state === "error" && <EmptyState title="Could not load customers" body="Check your connection and try again." action={<Button onClick={() => setTries((n) => n + 1)}>Try again</Button>} />}
      {state === "ready" && shown.length === 0 && status !== "all" && <p className="py-6 text-center text-muted-foreground">No customers with this status{more ? " on the loaded pages. Load more to look further" : ""}.</p>}
      {state === "ready" && rows.length === 0 && (filter === "all" ? <EmptyState title="No customers yet" body="Bills appear here once you have customers." /> : <p className="py-6 text-center text-muted-foreground">{filter === "dues" ? "Nobody has dues pending." : "Nobody has owed for two months or more."}</p>)}
      <ul className="grid gap-3 min-[1200px]:grid-cols-2">
        {state === "ready" && shown.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-[14px] border border-border bg-surface p-4">
            <Link to={`../customers/${c.id}`} className="min-w-0 flex-1">
              <p className="font-display text-row font-bold break-words">{c.name}</p>
              <p className="text-caption text-muted-foreground">
                {spot(c)}
                {c.dueSince && (c.duePaise ?? 0) > 0 ? ` · due since ${c.dueSince === "0000-00" ? "before the app" : periodLabel(c.dueSince, false)}` : ""}
              </p>
            </Link>
            <PayStatus c={c} claimed={claimed.has(c.id)} />
            {(c.duePaise ?? 0) > 0 && <AmountText paise={c.duePaise!} tone="due" className="text-row" />}
            <Button size="sm" variant="outline" nativeButton={false} render={<Link to={`../customers/${c.id}/bill`} aria-label={`WhatsApp bill for ${c.name}`} />}><Send aria-hidden /> Bill</Button>
          </li>
        ))}
      </ul>
      {more && filter === "all" && <Button variant="outline" onClick={() => void loadMore()}>Load more</Button>}
    </>
  );
}

/**
 * The oldest month that is over and not closed. Closing turns its deliveries into one stored bill and one ledger entry
 * per customer, so its bills are never rebuilt from deliveries again. Needs a connection (server reads only).
 */
function CloseMonthCard({ month, later, onClosed }: { month: string; later: number; onClosed: () => void }) {
  const { base } = useOwner();
  const [busy, setBusy] = useState<string | null>(null);
  const [unpriced, setUnpriced] = useState(0);
  const run = async (allowUnpriced = false) => {
    setBusy("Reading deliveries…");
    try {
      const r = await closeMonth(base.bid, month, { allowUnpriced, onProgress: (d, t) => setBusy(`Saving bills ${d} of ${t}…`) });
      toast.success(`${periodLabel(month)} closed: ${r.billed} bill${r.billed === 1 ? "" : "s"} added to dues.`);
      onClosed();
    } catch (e) {
      if (e instanceof UnpricedError) setUnpriced(e.count);
      else if (e instanceof Error && e.message === "offline") toast.error("Closing a month needs a connection. Try again when you are online.");
      else {
        console.error(e);
        toast.error("Could not close the month. Some bills may be saved already; try again to finish.");
      }
    } finally {
      setBusy(null);
    }
  };
  return (
    <section aria-label="Close month" className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-display text-group">Close {periodLabel(month)} bills</h2>
          <p className="text-caption text-muted-foreground">
            Adds each customer's {periodLabel(month, false)} charges to their dues, once. Later bills then show it under previous dues.
            {later > 0 ? ` ${later} more month${later === 1 ? "" : "s"} after this.` : ""}
          </p>
        </div>
      </div>
      <Button size="lg" disabled={!!busy} onClick={() => void run()}>{busy ?? `Close ${periodLabel(month, false)}`}</Button>
      <ConfirmDialog
        open={unpriced > 0}
        onOpenChange={(o) => !o && setUnpriced(0)}
        title="Some deliveries have no rate"
        body={`${unpriced} delivered item${unpriced === 1 ? "" : "s"} in ${periodLabel(month)} had no rate on ${unpriced === 1 ? "its" : "their"} day. Set the rate (Settings, Items and rates, with an earlier start date) and close again, or close now and leave ${unpriced === 1 ? "it" : "them"} out.`}
        confirmLabel="Close and leave out"
        onConfirm={() => {
          setUnpriced(0);
          void run(true);
        }}
      />
    </section>
  );
}

/**
 * "I have paid" claims waiting for the owner. Live while Billing is open (the only claims listener), 20 at a time.
 * Hidden when there are none.
 */
function PendingClaims({ claims: { rows, more, ready, error }, onMore }: { claims: ReturnType<typeof usePendingClaims>; onMore: () => void }) {
  if (error) return <p className="text-caption text-danger">Could not load payment claims. Check your connection.</p>;
  if (!rows.length) return null;
  return (
    <section aria-label="Payments to confirm" className="flex flex-col gap-2 rounded-[16px] border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-group">Payments to confirm</h2>
        <StatusChip status="claimed">{more ? `${rows.length}+` : rows.length} waiting</StatusChip>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((c) => (
          <li key={c.id}>
            <Link to={`../claims/${c.id}`} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-row font-bold">{c.customerName}</span>
                <span className="block truncate text-caption text-muted-foreground">{c.utr ? `UTR ${c.utr}` : "No UTR"} · {format(claimTime(c), "d MMM, h:mm a")}</span>
              </span>
              <AmountText paise={c.amountPaise} className="text-row" />
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {more && <Button variant="outline" disabled={!ready} onClick={onMore}>Show more</Button>}
    </section>
  );
}

/** Payment status of one customer from the stored dues (no reads): Paid, Unpaid, Partial or Payment claimed. */
function PayStatus({ c, claimed }: { c: CustomerRow; claimed: boolean }) {
  const s = paymentStatus(c, claimed);
  if (s === "paid") return (c.dues || c.duePaise != null) ? <StatusChip status="paid" /> : null;
  return <StatusChip status={s} />;
}

/** Entry to the one-by-one send of the last closed month's bills (D4). */
function SendCard({ month }: { month: string }) {
  return (
    <section aria-label="Send bills" className="flex items-center gap-3 rounded-[16px] border border-border bg-surface p-4">
      <Send className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-group">Send {periodLabel(month, false).split(" ")[0]} bills</h2>
        <p className="text-caption text-muted-foreground">One customer at a time on WhatsApp, with a Bill sent mark.</p>
      </div>
      <Button size="sm" nativeButton={false} render={<Link to="send" />}>Open</Button>
    </section>
  );
}
