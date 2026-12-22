import { formatPaise, monthKey, today as todayKey, tomorrow as tomorrowKey, type Customer, type DailySummary } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { AttentionRow } from "@/components/app/AttentionRow";
import { DayBars, ItemBars } from "@/components/app/BarRows";
import { BrandLockup } from "@/components/app/BrandLockup";
import { EarningsHero } from "@/components/app/EarningsHero";
import { EmptyState } from "@/components/app/EmptyState";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { loadAttention, loadLedgerTotals, loadSummaries, shiftDay, type LedgerTotals } from "./data";

type Tab = "today" | "week" | "month";
const TABS = [
  { value: "today", label: "Today" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

const Card = ({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) => (
  <section aria-label={title} className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4">
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-group">{title}</h2>
      {aside && <span className="text-caption text-muted-foreground">{aside}</span>}
    </div>
    {children}
  </section>
);

/**
 * Owner dashboard. Everything on it comes from the daily summary documents (at most 31 reads) plus a few
 * aggregation reads over the dues cached on customer docs; the ledger and delivery records are never scanned. A day with no summary (Today never opened) counts as nothing.
 */
export default function DashboardPage() {
  const { base } = useOwner();
  const desktop = useIsDesktop();
  const [tab, setTab] = useState<Tab>("today");
  const today = todayKey(base.tz);
  const month = monthKey(today);
  const from = useMemo(() => (shiftDay(today, -6) < `${month}-01` ? shiftDay(today, -6) : `${month}-01`), [today, month]);
  const [summaries, setSummaries] = useState<DailySummary[] | null>(null);
  const [ledger, setLedger] = useState<LedgerTotals | null>(null);
  const [attention, setAttention] = useState<{ changes: number; joins: number; claims: number; complaints: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const spotOf = (c: Customer) => {
      const area = base.areas.find((a) => a.id === c.areaId);
      const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
      return [area?.name, c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? `House ${c.houseNo}` : ""].filter(Boolean).join(" ");
    };
    Promise.all([loadSummaries(base.bid, from, today), loadLedgerTotals(base.bid, month, spotOf), loadAttention(base.bid, tomorrowKey(base.tz))])
      .then(([s, l, a]) => {
        if (!live) return;
        setSummaries(s);
        setLedger(l);
        setAttention(a);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [base.bid, base.tz, base.areas, from, today, month]);

  const view = useMemo(() => {
    const all = summaries ?? [];
    const last7 = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
    const range = tab === "month" ? all.filter((s) => s.date.startsWith(month)) : tab === "week" ? all.filter((s) => s.date >= last7[0]!) : all.filter((s) => s.date === today);
    const sum = (f: (s: DailySummary) => number) => range.reduce((n, s) => n + f(s), 0);
    const items = new Map<string, { name: string; unit: string; qty: number }>();
    for (const s of range) for (const d of s.delivered ?? []) {
      const cur = items.get(`${d.name}|${d.unit}`) ?? { ...d, qty: 0 };
      cur.qty = Math.round((cur.qty + d.qty) * 1000) / 1000;
      items.set(`${d.name}|${d.unit}`, cur);
    }
    const byDate = new Map(all.map((s) => [s.date, s]));
    const barDays = tab === "month" ? Array.from({ length: Number(today.slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`) : last7;
    return {
      earned: sum((s) => s.earnedPaise ?? 0),
      delivered: sum((s) => s.counts.delivered),
      pending: sum((s) => s.counts.pending),
      skipped: sum((s) => s.counts.skipped),
      unpriced: sum((s) => s.unpriced ?? 0),
      // Estimated profit from the stored summaries (days with costs entered); no scan of deliveries.
      profit: range.some((s) => s.profit)
        ? {
            earned: sum((s) => s.profit?.earnedPaise ?? 0),
            cost: sum((s) => s.profit?.costPaise ?? 0),
            left: sum((s) => s.profit?.uncostedPaise ?? 0),
            days: range.filter((s) => s.profit).length,
            of: range.length,
          }
        : null,
      items: [...items.values()].sort((a, b) => b.qty - a.qty),
      has: range.length > 0,
      bars: barDays.map((k) => ({ key: k, label: tab === "month" ? String(Number(k.slice(8))) : format(parseISO(k), "EEE"), value: byDate.get(k)?.earnedPaise ?? 0, title: formatPaise(byDate.get(k)?.earnedPaise ?? 0) })),
      billed: all.filter((s) => s.date.startsWith(month)).reduce((n, s) => n + (s.earnedPaise ?? 0), 0),
    };
  }, [summaries, tab, today, month]);

  // This month's deliveries are not in the ledger until the month is closed, so they are added to what customers
  // already owe. dueTotal is after payments (the ledger has them), so payments are not taken off a second time.
  const outstanding = Math.max(0, (ledger?.dueTotal ?? 0) + view.billed);
  const owedThisMonth = outstanding + (ledger?.collected ?? 0);
  const pct = owedThisMonth > 0 ? Math.min(100, Math.round(((ledger?.collected ?? 0) / owedThisMonth) * 100)) : 0;
  const base0 = `/o/${base.bid}`;
  const label = { today: "Earned today", week: "Earned, last 7 days", month: `Earned in ${format(parseISO(today), "MMMM")}` }[tab];
  const rows = attention ? [attention.complaints > 0 && { n: attention.complaints, to: `${base0}/complaints`, text: `${attention.complaints} "Not received" complaint${attention.complaints === 1 ? "" : "s"}` }, attention.claims > 0 && { n: attention.claims, to: `${base0}/billing`, text: `${attention.claims} payment${attention.claims === 1 ? "" : "s"} to confirm ("I have paid")` }, attention.changes > 0 && { n: attention.changes, to: `${base0}/today`, text: `${attention.changes} customer${attention.changes === 1 ? "" : "s"} changed tomorrow's order` }, attention.joins > 0 && { n: attention.joins, to: `${base0}/customers`, text: `${attention.joins} new join request${attention.joins === 1 ? "" : "s"}` }].filter((r) => r !== false) : [];

  const header = (
    <header className="flex flex-col gap-1">
      {!desktop && <BrandLockup size="sm" />}
      <p className="text-label font-semibold text-muted-foreground">{base.name}</p>
      <h1 className="font-display text-heading">Dashboard</h1>
    </header>
  );

  if (failed) return <>{header}<EmptyState title="Could not load the dashboard" body="Check your connection and try again." action={<Button onClick={() => location.reload()}>Try again</Button>} /></>;
  if (!summaries || !ledger) return <>{header}<p className="text-muted-foreground" aria-busy>Loading…</p></>;

  const earnings = (
    <>
      <EarningsHero label={label} paise={view.earned} delivered={view.delivered} pending={view.pending} skipped={view.skipped} />
      {view.unpriced > 0 && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{view.unpriced} delivered item{view.unpriced === 1 ? " has" : "s have"} no rate, so {view.unpriced === 1 ? "it is" : "they are"} not counted. Set the rates in Settings.</p>}
      {view.profit ? (
        <section aria-label="Estimated profit" className="flex flex-col gap-1 rounded-[16px] border border-border bg-surface p-4">
          <h2 className="text-meta font-bold tracking-[0.08em] text-muted-foreground uppercase">{{ today: "Estimated profit today", week: "Estimated profit, last 7 days", month: `Estimated profit in ${format(parseISO(today), "MMMM")}` }[tab]}</h2>
          <AmountText paise={view.profit.earned - view.profit.cost} size="hero" tone={view.profit.earned < view.profit.cost ? "due" : "default"} />
          <p className="text-caption text-muted-foreground">Earned {formatPaise(view.profit.earned)}, minus cost {formatPaise(view.profit.cost)}</p>
          <p className="text-meta text-muted-foreground">Estimate: revenue minus the purchase cost of what was delivered.{view.profit.left > 0 ? ` ${formatPaise(view.profit.left)} from items with no cost is left out.` : ""}{view.profit.days < view.profit.of ? ` Counts ${view.profit.days} of ${view.profit.of} days (costs were added later).` : ""}</p>
        </section>
      ) : (
        <Link to={`${base0}/settings/profit`} className="rounded-[12px] border border-dashed border-border px-3 py-2 text-caption text-muted-foreground hover:bg-surface2">Optional: add what you pay for items to see estimated profit here.</Link>
      )}
      {!view.has && <p className="rounded-[12px] border border-border bg-surface px-3 py-2 text-caption text-muted-foreground">No numbers yet for this period. Open Today and mark deliveries; the totals appear a few seconds later.</p>}
    </>
  );
  const itemsCard = (
    <Card title={tab === "today" ? "Delivered today by item" : tab === "week" ? "Delivered this week by item" : "Delivered this month by item"}>
      {view.items.length ? <ItemBars items={view.items} /> : <p className="text-caption text-muted-foreground">Nothing delivered yet.</p>}
    </Card>
  );
  const chartCard = (
    <Card title="Daily earnings" aside={tab === "month" ? format(parseISO(today), "MMMM") : `Last 7 days · today ${formatPaise(view.bars.at(-1)?.value ?? 0)}`}>
      <DayBars days={view.bars} />
    </Card>
  );
  const collections = (
    <Card title={`Collections · ${format(parseISO(today), "MMMM")}`}>
      <div className="grid grid-cols-3 gap-2">
        {[
          { l: "Billed", v: view.billed, t: "default" as const },
          { l: "Collected", v: ledger.collected, t: "default" as const },
          { l: "Outstanding", v: outstanding, t: "due" as const },
        ].map((x) => (
          <div key={x.l}>
            <p className="text-caption text-muted-foreground">{x.l}</p>
            <AmountText paise={x.v} tone={x.t} className="text-row" />
          </div>
        ))}
      </div>
      <div className="h-3 rounded-full bg-surface2" role="img" aria-label={`${pct}% collected`}><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
      <p className="text-meta text-muted-foreground">Billed is this month's deliveries so far. Outstanding also counts earlier dues from the ledger.</p>
      {ledger.overdue > 0 && <AttentionRow count={ledger.overdue} to={`${base0}/billing`}>{ledger.overdue} customer{ledger.overdue === 1 ? " owes" : "s owe"} for 2+ months (Billing, "Due 2+ months")</AttentionRow>}
      {ledger.top.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border">
          {ledger.top.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0"><span className="block font-semibold">{t.name}</span><span className="block text-caption text-muted-foreground">{t.spot}</span></span>
              <AmountText paise={t.paise} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-muted-foreground">No customer owes anything from earlier.</p>
      )}
    </Card>
  );
  const attentionCard = (
    <Card title="Needs your attention">
      {rows.length ? <div>{rows.map((r, i) => <AttentionRow key={i} count={r.n} to={r.to}>{r.text}</AttentionRow>)}</div> : <p className="text-caption text-muted-foreground">All clear. Payment claims, "Not received" complaints, changed orders and join requests show here.</p>}
    </Card>
  );

  return (
    <>
      {header}
      <SegmentedControl label="Period" options={TABS} value={tab} onChange={setTab} />
      {desktop ? (
        <div className="grid items-start gap-4 grid-cols-2">
          <div className="flex flex-col gap-4">{earnings}{itemsCard}{chartCard}</div>
          <div className="flex flex-col gap-4">{collections}{attentionCard}</div>
        </div>
      ) : (
        <>{earnings}{itemsCard}{chartCard}{collections}{attentionCard}</>
      )}
    </>
  );
}
