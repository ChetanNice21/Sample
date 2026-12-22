import { formatPaise, monthKey, today as todayKey, tomorrow as tomorrowKey, type Customer, type DailySummary } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("dashboard");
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
      return [area?.name, c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? t("house", { no: c.houseNo }) : ""].filter(Boolean).join(" ");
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
  }, [base.bid, base.tz, base.areas, from, today, month, t]);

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
  const monthName = format(parseISO(today), "MMMM");
  const label = { today: t("earned.today"), week: t("earned.week"), month: t("earned.month", { month: monthName }) }[tab];
  const tabs = [
    { value: "today", label: t("tab.today") },
    { value: "week", label: t("tab.week") },
    { value: "month", label: t("tab.month") },
  ] as const;
  const rows = attention ? [attention.complaints > 0 && { n: attention.complaints, to: `${base0}/complaints`, text: t("attention.complaints", { count: attention.complaints }) }, attention.claims > 0 && { n: attention.claims, to: `${base0}/billing`, text: t("attention.claims", { count: attention.claims }) }, attention.changes > 0 && { n: attention.changes, to: `${base0}/today`, text: t("attention.changes", { count: attention.changes }) }, attention.joins > 0 && { n: attention.joins, to: `${base0}/customers`, text: t("attention.joins", { count: attention.joins }) }].filter((r) => r !== false) : [];

  const header = (
    <header className="flex flex-col gap-1">
      {!desktop && <BrandLockup size="sm" />}
      <p className="text-label font-semibold text-muted-foreground">{base.name}</p>
      <h1 className="font-display text-heading">{t("title")}</h1>
    </header>
  );

  if (failed) return <>{header}<EmptyState title={t("loadError")} body={t("checkConnection")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (!summaries || !ledger) return <>{header}<p className="text-muted-foreground" aria-busy>{t("loading")}</p></>;

  const earnings = (
    <>
      <EarningsHero label={label} paise={view.earned} delivered={view.delivered} pending={view.pending} skipped={view.skipped} />
      {view.unpriced > 0 && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{t("unpriced", { count: view.unpriced })}</p>}
      {view.profit ? (
        <section aria-label={t("profit.title")} className="flex flex-col gap-1 rounded-[16px] border border-border bg-surface p-4">
          <h2 className="text-meta font-bold tracking-[0.08em] text-muted-foreground uppercase">{{ today: t("profit.today"), week: t("profit.week"), month: t("profit.month", { month: monthName }) }[tab]}</h2>
          <AmountText paise={view.profit.earned - view.profit.cost} size="hero" tone={view.profit.earned < view.profit.cost ? "due" : "default"} />
          <p className="text-caption text-muted-foreground">{t("profit.line", { earned: formatPaise(view.profit.earned), cost: formatPaise(view.profit.cost) })}</p>
          <p className="text-meta text-muted-foreground">{t("profit.note")}{view.profit.left > 0 ? ` ${t("profit.left", { amount: formatPaise(view.profit.left) })}` : ""}{view.profit.days < view.profit.of ? ` ${t("profit.days", { days: view.profit.days, of: view.profit.of })}` : ""}</p>
        </section>
      ) : (
        <Link to={`${base0}/settings/profit`} className="rounded-[12px] border border-dashed border-border px-3 py-2 text-caption text-muted-foreground hover:bg-surface2">{t("profit.optional")}</Link>
      )}
      {!view.has && <p className="rounded-[12px] border border-border bg-surface px-3 py-2 text-caption text-muted-foreground">{t("noNumbers")}</p>}
    </>
  );
  const itemsCard = (
    <Card title={t(`items.${tab}`)}>
      {view.items.length ? <ItemBars items={view.items} /> : <p className="text-caption text-muted-foreground">{t("items.none")}</p>}
    </Card>
  );
  const chartCard = (
    <Card title={t("chart.title")} aside={tab === "month" ? monthName : t("chart.last7", { amount: formatPaise(view.bars.at(-1)?.value ?? 0) })}>
      <DayBars days={view.bars} />
    </Card>
  );
  const collections = (
    <Card title={t("collections.title", { month: monthName })}>
      <div className="grid grid-cols-3 gap-2">
        {[
          { l: t("collections.billed"), v: view.billed, tone: "default" as const },
          { l: t("collections.collected"), v: ledger.collected, tone: "default" as const },
          { l: t("collections.outstanding"), v: outstanding, tone: "due" as const },
        ].map((x) => (
          <div key={x.l}>
            <p className="text-caption text-muted-foreground">{x.l}</p>
            <AmountText paise={x.v} tone={x.tone} className="text-row" />
          </div>
        ))}
      </div>
      <div className="h-3 rounded-full bg-surface2" role="img" aria-label={t("collections.pct", { pct })}><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
      <p className="text-meta text-muted-foreground">{t("collections.note")}</p>
      {ledger.overdue > 0 && <AttentionRow count={ledger.overdue} to={`${base0}/billing`}>{t("collections.overdue", { count: ledger.overdue })}</AttentionRow>}
      {ledger.top.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border">
          {ledger.top.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0"><span className="block font-semibold">{c.name}</span><span className="block text-caption text-muted-foreground">{c.spot}</span></span>
              <AmountText paise={c.paise} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-muted-foreground">{t("collections.none")}</p>
      )}
    </Card>
  );
  const attentionCard = (
    <Card title={t("attention.title")}>
      {rows.length ? <div>{rows.map((r, i) => <AttentionRow key={i} count={r.n} to={r.to}>{r.text}</AttentionRow>)}</div> : <p className="text-caption text-muted-foreground">{t("attention.clear")}</p>}
    </Card>
  );

  return (
    <>
      {header}
      <SegmentedControl label={t("period")} options={tabs} value={tab} onChange={setTab} />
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
