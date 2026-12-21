import { monthKey, periodLabel, today as todayKey } from "@doordelee/shared";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { BarChart3, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { loadCustomers, loadFirstPage, loadPageExtras, type CustomerRow } from "@/features/customers/data";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";

/** Billing: every customer with what they owe and a button to open their bill. Month-close bills and bulk send come in the next phase. */
export default function BillingPage() {
  const { base } = useOwner();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [more, setMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [filter, setFilter] = useState<"all" | "dues">("all");
  const last = useRef<QueryDocumentSnapshot | undefined>(undefined);

  const load = useCallback(async (fresh = false) => {
    try {
      const page = await loadFirstPage(base.bid, fresh);
      last.current = page.last;
      setRows(page.rows);
      setMore(page.more);
      setBalances(page.balances);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [base.bid]);
  useEffect(() => {
    // One-off fetch on mount; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const loadMore = async () => {
    const page = await loadCustomers(base.bid, last.current);
    const extras = await loadPageExtras(base.bid, page.rows.map((r) => r.id));
    last.current = page.last;
    setRows((r) => [...r, ...page.rows]);
    setBalances((b) => ({ ...b, ...extras.balances }));
    setMore(page.more);
  };

  const month = monthKey(todayKey(base.tz));
  const shown = rows.filter((c) => filter === "all" || (balances[c.id] ?? 0) > 0);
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
      <ChipGroup label="Filter">
        <Chip selected={filter === "all"} onClick={() => setFilter("all")}>All customers</Chip>
        <Chip selected={filter === "dues"} onClick={() => setFilter("dues")}>Dues pending</Chip>
      </ChipGroup>
      {state === "loading" && <p className="text-muted-foreground" aria-busy>Loading customers…</p>}
      {state === "error" && <EmptyState title="Could not load customers" body="Check your connection and try again." action={<Button onClick={() => void load(true)}>Try again</Button>} />}
      {state === "ready" && rows.length === 0 && <EmptyState title="No customers yet" body="Bills appear here once you have customers." />}
      {state === "ready" && rows.length > 0 && shown.length === 0 && <p className="py-6 text-center text-muted-foreground">Nobody has dues pending.</p>}
      <ul className="grid gap-3 min-[1200px]:grid-cols-2">
        {shown.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-[14px] border border-border bg-surface p-4">
            <Link to={`../customers/${c.id}`} className="min-w-0 flex-1">
              <p className="font-display text-row font-bold break-words">{c.name}</p>
              <p className="text-caption text-muted-foreground">{spot(c)}</p>
            </Link>
            {(balances[c.id] ?? 0) > 0 && <AmountText paise={balances[c.id]!} tone="due" className="text-row" />}
            <Button size="sm" variant="outline" nativeButton={false} render={<Link to={`../customers/${c.id}/bill`} aria-label={`WhatsApp bill for ${c.name}`} />}><Send aria-hidden /> Bill</Button>
          </li>
        ))}
      </ul>
      {more && <Button variant="outline" onClick={() => void loadMore()}>Load more</Button>}
    </>
  );
}
