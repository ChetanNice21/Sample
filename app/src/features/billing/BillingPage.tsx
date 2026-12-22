import { monthKey, monthsToClose, paymentStatus, today as todayKey, type PaymentStatus } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { format } from "@/i18n/date";
import { BarChart3, ChevronRight, Lock, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("billing");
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
    return [area?.name, c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? t("send.house", { no: c.houseNo }) : ""].filter(Boolean).join(" · ");
  };

  return (
    <>
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-label font-semibold text-muted-foreground">{base.name} · {periodLabel(month)}</p>
          <h1 className="font-display text-heading">{t("page.title")}</h1>
        </div>
        {!desktop && <Button size="icon" variant="outline" aria-label={t("page.dashboard")} onClick={() => navigate("../dashboard")}><BarChart3 /></Button>}
      </header>
      <PendingClaims claims={claims} onMore={() => setClaimSize((n) => n + 20)} />
      {base.closedThrough && <SendCard month={base.closedThrough} />}
      {toClose.length > 0 && <CloseMonthCard month={toClose[0]!} later={toClose.length - 1} onClosed={() => { refresh(); setTries((n) => n + 1); }} />}
      <ChipGroup label={t("page.filter")}>
        <Chip selected={filter === "all"} onClick={() => setFilter("all")}>{t("page.allCustomers")}</Chip>
        <Chip selected={filter === "dues"} onClick={() => setFilter("dues")}>{t("page.duesPending")}</Chip>
        <Chip selected={filter === "overdue"} onClick={() => setFilter("overdue")}>{t("page.due2")}</Chip>
      </ChipGroup>
      <ChipGroup label={t("page.payStatus")}>
        {(["all", "unpaid", "partial", "claimed", "paid"] as const).map((k) => (
          <Chip key={k} selected={status === k} onClick={() => setStatus(k)}>{t(`page.status.${k}`)}</Chip>
        ))}
      </ChipGroup>
      {state === "loading" && <p className="text-muted-foreground" aria-busy>{t("page.loading")}</p>}
      {state === "error" && <EmptyState title={t("page.loadError")} body={t("checkConnection")} action={<Button onClick={() => setTries((n) => n + 1)}>{t("tryAgain")}</Button>} />}
      {state === "ready" && shown.length === 0 && status !== "all" && <p className="py-6 text-center text-muted-foreground">{more ? t("page.noStatusMore") : t("page.noStatus")}</p>}
      {state === "ready" && rows.length === 0 && (filter === "all" ? <EmptyState title={t("page.noCustomers")} body={t("page.noCustomersBody")} /> : <p className="py-6 text-center text-muted-foreground">{filter === "dues" ? t("page.noDues") : t("page.noOverdue")}</p>)}
      <ul className="grid gap-3 min-[1200px]:grid-cols-2">
        {state === "ready" && shown.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-border bg-surface p-4">
            <Link to={`../customers/${c.id}`} className="min-w-[45%] flex-1">
              <p className="font-display text-row font-bold break-words">{c.name}</p>
              <p className="text-caption text-muted-foreground">
                {spot(c)}
                {c.dueSince && (c.duePaise ?? 0) > 0 ? ` · ${t("page.dueSince", { since: c.dueSince === "0000-00" ? t("page.beforeApp") : periodLabel(c.dueSince, false) })}` : ""}
              </p>
            </Link>
            <PayStatus c={c} claimed={claimed.has(c.id)} />
            {(c.duePaise ?? 0) > 0 && <AmountText paise={c.duePaise!} tone="due" className="text-row" />}
            <Button size="sm" variant="outline" className="ml-auto" nativeButton={false} render={<Link to={`../customers/${c.id}/bill`} aria-label={t("page.billFor", { name: c.name })} />}><Send aria-hidden /> {t("page.bill")}</Button>
          </li>
        ))}
      </ul>
      {more && filter === "all" && <Button variant="outline" onClick={() => void loadMore()}>{t("send.loadMore")}</Button>}
    </>
  );
}

/**
 * The oldest month that is over and not closed. Closing turns its deliveries into one stored bill and one ledger entry
 * per customer, so its bills are never rebuilt from deliveries again. Needs a connection (server reads only).
 */
function CloseMonthCard({ month, later, onClosed }: { month: string; later: number; onClosed: () => void }) {
  const { t } = useTranslation("billing");
  const { base } = useOwner();
  const [busy, setBusy] = useState<string | null>(null);
  const [unpriced, setUnpriced] = useState(0);
  const run = async (allowUnpriced = false) => {
    setBusy(t("close.reading"));
    try {
      const r = await closeMonth(base.bid, month, { allowUnpriced, onProgress: (d, tot) => setBusy(t("close.saving", { done: d, total: tot })) });
      toast.success(t("close.done", { month: periodLabel(month), count: r.billed }));
      onClosed();
    } catch (e) {
      if (e instanceof UnpricedError) setUnpriced(e.count);
      else if (e instanceof Error && e.message === "offline") toast.error(t("close.offline"));
      else {
        console.error(e);
        toast.error(t("close.failed"));
      }
    } finally {
      setBusy(null);
    }
  };
  return (
    <section aria-label={t("close.aria")} className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-display text-group">{t("close.title", { month: periodLabel(month) })}</h2>
          <p className="text-caption text-muted-foreground">
            {t("close.body", { month: periodLabel(month, false) })}
            {later > 0 ? ` ${t("close.later", { count: later })}` : ""}
          </p>
        </div>
      </div>
      <Button size="lg" disabled={!!busy} onClick={() => void run()}>{busy ?? t("close.button", { month: periodLabel(month, false) })}</Button>
      <ConfirmDialog
        open={unpriced > 0}
        onOpenChange={(o) => !o && setUnpriced(0)}
        title={t("close.unpricedTitle")}
        body={t("close.unpricedBody", { count: unpriced, month: periodLabel(month) })}
        confirmLabel={t("close.leaveOut")}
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
  const { t } = useTranslation("billing");
  if (error) return <p className="text-caption text-danger">{t("claims.loadError")}</p>;
  if (!rows.length) return null;
  return (
    <section aria-label={t("claims.title")} className="flex flex-col gap-2 rounded-[16px] border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-group">{t("claims.title")}</h2>
        <StatusChip status="claimed">{t("claims.waiting", { n: more ? `${rows.length}+` : String(rows.length) })}</StatusChip>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((c) => (
          <li key={c.id}>
            <Link to={`../claims/${c.id}`} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-row font-bold">{c.customerName}</span>
                <span className="block truncate text-caption text-muted-foreground">{c.utr ? t("claims.utr", { utr: c.utr }) : t("claims.noUtr")} · {format(claimTime(c), "d MMM, h:mm a")}</span>
              </span>
              <AmountText paise={c.amountPaise} className="text-row" />
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {more && <Button variant="outline" disabled={!ready} onClick={onMore}>{t("claims.showMore")}</Button>}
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
  const { t } = useTranslation("billing");
  return (
    <section aria-label={t("send.title")} className="flex items-center gap-3 rounded-[16px] border border-border bg-surface p-4">
      <Send className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-group">{t("send.titleMonth", { month: periodLabel(month, false).split(" ")[0] })}</h2>
        <p className="text-caption text-muted-foreground">{t("page.sendCardBody")}</p>
      </div>
      <Button size="sm" nativeButton={false} render={<Link to="send" />}>{t("page.open")}</Button>
    </section>
  );
}
