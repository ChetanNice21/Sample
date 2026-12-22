import { dayRatesOn, formatPaise, isNewerRate, parseRupees, today as todayKey, type Rate } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { Select } from "@/components/app/SelectField";
import { StatusChip } from "@/components/app/StatusChip";
import { Toggle } from "@/components/app/Toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadRates } from "@/features/billing/data";
import { useOwner } from "@/features/owner/owner-context";
import { StepCard } from "@/features/setup/WizardLayout";
import { earliestRateDay, saveRate } from "./rates";

const DAYS = [
  { n: 1, s: "Mon" },
  { n: 2, s: "Tue" },
  { n: 3, s: "Wed" },
  { n: 4, s: "Thu" },
  { n: 5, s: "Fri" },
  { n: 6, s: "Sat" },
  { n: 7, s: "Sun" },
];
const dayNames = (wds: number[]) => wds.map((n) => DAYS[n - 1]!.s).join(", ");
const nice = (d: string) => format(parseISO(d), "d MMM yyyy");

/**
 * Items and rates (S2): current rates, a rate change from a chosen date, day-specific rates (for example a higher
 * Sunday newspaper price) and the rate history. Every change is a new rate doc; nothing is overwritten.
 */
export default function RatesPage() {
  const { base } = useOwner();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const items = base.items.filter((i) => i.packSizes.length > 0);
  const item = items.find((i) => i.id === params.get("item")) ?? items[0];
  const today = todayKey(base.tz);
  const minDay = earliestRateDay(base.closedThrough);
  const [rates, setRates] = useState<Rate[] | null | "error">(null);
  const [pack, setPack] = useState("");
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(today);
  const [error, setError] = useState("");
  const [dayOn, setDayOn] = useState(false);
  const [days, setDays] = useState<number[]>([7]);
  const [dayAmount, setDayAmount] = useState("");
  const [dayFrom, setDayFrom] = useState(today);
  const [dayError, setDayError] = useState("");

  useEffect(() => {
    let live = true;
    loadRates(base.bid)
      .then((r) => live && setRates(r))
      .catch(() => live && setRates("error"));
    return () => {
      live = false;
    };
  }, [base.bid]);

  const packId = item?.packSizes.some((p) => p.id === pack) ? pack : (item?.packSizes[0]?.id ?? "");
  const mine = rates && rates !== "error" && item ? rates.filter((r) => r.itemId === item.id) : [];
  const history = [...mine].sort((a, b) => (isNewerRate(a, b) ? -1 : 1));
  const hasDayRates = item ? item.packSizes.some((p) => Object.keys(dayRatesOn(mine, item.id, p.id, "9999-12-31")).length > 0) : false;

  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">Items and rates</h1>
        {item && <p className="truncate text-caption text-muted-foreground">{item.name}</p>}
      </div>
    </header>
  );
  if (!item) return <>{head}<EmptyState title="No items yet" body="Add items and pack sizes in setup first." action={<Button onClick={() => navigate(`/o/${base.bid}/setup/2`)}>Open setup</Button>} /></>;
  if (rates === "error") return <>{head}<EmptyState title="Could not load rates" body="Check your connection and try again." action={<Button onClick={() => location.reload()}>Try again</Button>} /></>;
  if (!rates) return <>{head}<p className="text-muted-foreground" aria-busy>Loading rates…</p></>;

  const packLabel = (id: string) => item.packSizes.find((p) => p.id === id)?.label ?? "Pack";
  const add = (r: Omit<Rate, "businessId" | "createdAt">) => {
    saveRate(base.bid, r);
    setRates((rs) => [...(rs && rs !== "error" ? rs : []), { ...r, businessId: base.bid, createdAt: Date.now() }]);
  };
  const checkDay = (d: string) => (!d ? "Pick a date" : minDay && d < minDay ? `Bills up to ${nice(minDay)} are closed; pick ${nice(minDay)} or later` : "");

  const saveChange = () => {
    const p = parseRupees(amount);
    if (p == null) return setError("Enter a rate like 80");
    const bad = checkDay(from);
    if (bad) return setError(bad);
    add({ itemId: item.id, packSizeId: packId, amount: p, effectiveFrom: from });
    setAmount("");
    toast.success(`${packLabel(packId)} is ${formatPaise(p)} from ${nice(from)}`);
  };
  const saveDay = () => {
    const p = parseRupees(dayAmount);
    if (!days.length) return setDayError("Pick at least one day");
    if (p == null) return setDayError("Enter a rate like 10");
    const bad = checkDay(dayFrom);
    if (bad) return setDayError(bad);
    add({ itemId: item.id, packSizeId: packId, amount: p, effectiveFrom: dayFrom, weekdays: [...days].sort() });
    setDayAmount("");
    toast.success(`${packLabel(packId)} is ${formatPaise(p)} on ${dayNames(days)} from ${nice(dayFrom)}`);
  };
  const stopDay = (packSizeId: string, wd: number) => {
    const start = minDay && today < minDay ? minDay : today;
    add({ itemId: item.id, packSizeId, amount: 0, effectiveFrom: start, weekdays: [wd], cleared: true });
    toast.success(`${DAYS[wd - 1]!.s} rate stopped from ${nice(start)}`);
  };

  return (
    <>
      {head}
      {items.length > 1 && (
        <Select aria-label="Item" value={item.id} onChange={(e) => setParams({ item: e.target.value }, { replace: true })}>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </Select>
      )}
      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <div className="flex flex-col gap-4">
          <StepCard title="Current rates">
            <ul className="flex flex-col divide-y divide-border">
              {item.packSizes.map((p) => {
                const special = dayRatesOn(mine, item.id, p.id, today);
                const general = mine.filter((r) => r.packSizeId === p.id && !r.weekdays?.length && r.effectiveFrom <= today).sort((a, b) => (isNewerRate(a, b) ? -1 : 1))[0];
                return (
                  <li key={p.id} className="flex flex-col gap-1 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-body font-semibold">{p.label}</span>
                      <span className="text-body font-bold tabular-nums">{general ? formatPaise(general.amount) : "No rate"}</span>
                    </div>
                    {Object.entries(special).map(([wd, v]) => (
                      <div key={wd} className="flex items-center justify-between gap-3 text-caption text-muted-foreground">
                        <span>On {DAYS[Number(wd) - 1]!.s}</span>
                        <span className="flex items-center gap-2"><span className="tabular-nums">{formatPaise(v)}</span><Button size="sm" variant="outline" onClick={() => stopDay(p.id, Number(wd))}>Stop</Button></span>
                      </div>
                    ))}
                  </li>
                );
              })}
            </ul>
          </StepCard>

          <StepCard title="Change a rate" hint="The new rate starts on the date you pick. Old deliveries keep the old rate.">
            <FormField label="Pack size">
              <Select value={packId} onChange={(e) => setPack(e.target.value)}>
                {item.packSizes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="New rate" error={error}>
                <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
              </FormField>
              <FormField label="Effective from">
                <Input type="date" min={minDay} value={from} onChange={(e) => { setFrom(e.target.value); setError(""); }} />
              </FormField>
            </div>
            <Button size="lg" onClick={saveChange}>Save rate change</Button>
          </StepCard>

          <StepCard title="Different rate on certain days" hint="For example a higher Sunday rate">
            <div className="flex items-center justify-between gap-3">
              <span className="text-body font-semibold">Use day-specific rates</span>
              <Toggle label="Use day-specific rates" checked={dayOn || hasDayRates} onChange={setDayOn} />
            </div>
            {(dayOn || hasDayRates) && (
              <>
                <p className="text-caption text-muted-foreground">For {packLabel(packId)} (pick the pack size above). On these days this rate is used instead of the normal one.</p>
                <ChipGroup label="Days">
                  {DAYS.map((d) => (
                    <Chip key={d.n} small selected={days.includes(d.n)} onClick={() => { setDayError(""); setDays((x) => (x.includes(d.n) ? x.filter((n) => n !== d.n) : [...x, d.n])); }}>{d.s}</Chip>
                  ))}
                </ChipGroup>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Rate on these days" error={dayError}>
                    <Input inputMode="decimal" placeholder="₹ 0" value={dayAmount} onChange={(e) => { setDayAmount(e.target.value); setDayError(""); }} />
                  </FormField>
                  <FormField label="Effective from">
                    <Input type="date" min={minDay} value={dayFrom} onChange={(e) => { setDayFrom(e.target.value); setDayError(""); }} />
                  </FormField>
                </div>
                <Button size="lg" variant="outline" onClick={saveDay}>Save day rate</Button>
              </>
            )}
          </StepCard>
        </div>

        <StepCard title="Rate history">
          {history.length === 0 && <p className="text-caption text-muted-foreground">No rates yet.</p>}
          <ul className="flex flex-col divide-y divide-border">
            {history.map((r, i) => {
              const current = !r.weekdays?.length && r.effectiveFrom <= today && history.find((x) => x.packSizeId === r.packSizeId && !x.weekdays?.length && x.effectiveFrom <= today) === r;
              return (
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-body font-semibold">
                      {packLabel(r.packSizeId)} · {r.weekdays?.length ? `${dayNames(r.weekdays)} ${r.cleared ? "rate stopped" : formatPaise(r.amount)}` : formatPaise(r.amount)}
                    </span>
                    <span className="block text-caption text-muted-foreground">from {nice(r.effectiveFrom)}</span>
                  </span>
                  {current && <StatusChip tone="success">Current</StatusChip>}
                  {r.effectiveFrom > today && <StatusChip tone="pending">Upcoming</StatusChip>}
                </li>
              );
            })}
          </ul>
          <p className="text-caption text-muted-foreground">If a rate changes mid-month, bills show both rates.</p>
        </StepCard>
      </div>
    </>
  );
}
