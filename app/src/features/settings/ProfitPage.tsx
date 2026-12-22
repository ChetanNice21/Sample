import { formatPaise, parseRupees, today as todayKey, type DailySummary, type ItemCost } from "@doordelee/shared";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadSummaries } from "@/features/dashboard/data";
import { useOwner } from "@/features/owner/owner-context";
import { loadCosts, saveCosts } from "./costs";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";
const rupees = (p: number) => String(p / 100);

/**
 * S4: what you pay for each item (optional) and the estimated profit today. Costs are owner-only and are used for this
 * estimate only. Profit = what the delivered items earned minus what they cost you (cost of the delivered quantities);
 * items with no cost are left out. Today's figures come from the stored daily summary (1 read), never from deliveries.
 */
export default function ProfitPage() {
  const { base } = useOwner();
  const navigate = useNavigate();
  const today = todayKey(base.tz);
  const items = base.items.filter((i) => i.active && i.packSizes.length > 0);
  const [costs, setCosts] = useState<ItemCost[] | null | "error">(null);
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let live = true;
    Promise.all([loadCosts(base.bid), loadSummaries(base.bid, today, today)])
      .then(([c, s]) => {
        if (!live) return;
        setCosts(c);
        setSummary(s[0] ?? null);
        setDraft(Object.fromEntries(c.map((x) => [x.itemId, rupees(x.amount)])));
      })
      .catch(() => live && setCosts("error"));
    return () => {
      live = false;
    };
  }, [base.bid, today]);

  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">Purchase cost and profit</h1>
        <p className="text-caption text-muted-foreground">Optional</p>
      </div>
    </header>
  );
  if (costs === "error") return <>{head}<EmptyState title="Could not load costs" body="Check your connection and try again." action={<Button onClick={() => location.reload()}>Try again</Button>} /></>;
  if (!costs) return <>{head}<p className="text-muted-foreground" aria-busy>Loading…</p></>;

  // A pack cost is for items with one pack size ("per pack"); otherwise the cost is per unit of the item.
  const perOf = (i: (typeof items)[number]) => (i.packSizes.length === 1 && i.packSizes[0]!.qty !== 1 ? "pack" : "unit") as "unit" | "pack";
  const label = (i: (typeof items)[number]) => (perOf(i) === "pack" ? `${i.name}${i.name.includes(i.packSizes[0]!.label) ? "" : ` ${i.packSizes[0]!.label}`}, per pack` : `${i.name}, per ${i.unit}`);

  const save = () => {
    const next: Record<string, string> = {};
    const changes: Parameters<typeof saveCosts>[1] = [];
    for (const i of items) {
      const text = (draft[i.id] ?? "").trim();
      const old = costs.find((c) => c.itemId === i.id);
      if (!text) {
        if (old) changes.push({ itemId: i.id, per: old.per, amount: null });
        continue;
      }
      const p = parseRupees(text);
      if (p == null) next[i.id] = "Enter a cost like 62";
      else if (!old || old.amount !== p || old.per !== perOf(i)) changes.push({ itemId: i.id, per: perOf(i), amount: p, packSizeId: perOf(i) === "pack" ? i.packSizes[0]!.id : null });
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    if (!changes.length) return toast("Nothing changed");
    saveCosts(base.bid, changes);
    setCosts((cs) => {
      const rest = (cs && cs !== "error" ? cs : []).filter((c) => !changes.some((x) => x.itemId === c.itemId));
      return [...rest, ...changes.filter((c) => c.amount != null).map((c) => ({ businessId: base.bid, itemId: c.itemId, per: c.per, amount: c.amount!, packSizeId: c.packSizeId ?? null }))];
    });
    toast.success("Costs saved. Profit counts them from the next daily summary.");
  };

  const p = summary?.profit;
  const profit = p ? p.earnedPaise - p.costPaise : null;
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      {head}
      <section className={card} aria-label="What you pay">
        <div>
          <h2 className="font-display text-section">What you pay per unit</h2>
          <p className="text-caption text-muted-foreground">Used only to estimate profit. Customers and helpers never see this.</p>
        </div>
        {items.length === 0 && <p className="text-caption text-muted-foreground">Add items in setup first.</p>}
        {items.map((i) => (
          <FormField key={i.id} label={label(i)} error={errors[i.id]}>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-body text-muted-foreground" aria-hidden>₹</span>
              <Input className="pl-9" inputMode="decimal" placeholder="Not set" value={draft[i.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [i.id]: e.target.value }))} />
            </div>
          </FormField>
        ))}
        {items.length > 0 && <Button size="lg" block onClick={save}>Save costs</Button>}
      </section>

      <section className={card} aria-label="Estimated profit today">
        <p className="text-meta font-bold tracking-[0.08em] text-muted-foreground uppercase">Estimated profit today</p>
        {p && profit != null ? (
          <>
            <AmountText paise={profit} size="hero" tone={profit < 0 ? "due" : "default"} />
            <p className="text-caption text-muted-foreground">Earned {formatPaise(p.earnedPaise)}, minus cost {formatPaise(p.costPaise)}</p>
            {p.uncostedPaise > 0 && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{formatPaise(p.uncostedPaise)} earned from items with no cost is left out.</p>}
          </>
        ) : (
          <p className="text-caption text-muted-foreground">
            {costs.length === 0 ? "Add what you pay for at least one item to see an estimate." : "Nothing delivered yet today. The estimate appears a few seconds after you mark deliveries."}
          </p>
        )}
        <p className="text-meta text-muted-foreground">Estimate = what delivered items earned minus the cost of the delivered quantities. Not delivered, skipped and pending days count for nothing.</p>
      </section>

      {p && p.byItem.length > 0 && (
        <section className={card} aria-label="Profit by item today">
          <h2 className="font-display text-group">By item today</h2>
          <ul className="flex flex-col divide-y divide-border">
            {p.byItem.map((i) => (
              <li key={i.itemId} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-body font-semibold">{i.name}</span>
                <AmountText paise={i.earnedPaise - i.costPaise} tone={i.earnedPaise < i.costPaise ? "due" : "default"} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
