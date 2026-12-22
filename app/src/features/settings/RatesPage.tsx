import { dayRatesOn, formatPaise, isNewerRate, parseRupees, today as todayKey, type Rate } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const nice = (d: string) => format(parseISO(d), "d MMM yyyy");

/**
 * Items and rates (S2): current rates, a rate change from a chosen date, day-specific rates (for example a higher
 * Sunday newspaper price) and the rate history. Every change is a new rate doc; nothing is overwritten.
 */
export default function RatesPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { base } = useOwner();
  const navigate = useNavigate();
  const dayName = (n: number) => t(`day${n as 1}`);
  const dayNames = (wds: number[]) => wds.map(dayName).join(", ");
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
      <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">{t("ratesTitle")}</h1>
        {item && <p className="truncate text-caption text-muted-foreground">{item.name}</p>}
      </div>
    </header>
  );
  if (!item) return <>{head}<EmptyState title={t("ratesNoItems")} body={t("ratesNoItemsBody")} action={<Button onClick={() => navigate(`/o/${base.bid}/setup/2`)}>{t("ratesOpenSetup")}</Button>} /></>;
  if (rates === "error") return <>{head}<EmptyState title={t("ratesLoadFailed")} body={t("checkConnection")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (!rates) return <>{head}<p className="text-muted-foreground" aria-busy>{t("ratesLoading")}</p></>;

  const packLabel = (id: string) => item.packSizes.find((p) => p.id === id)?.label ?? t("ratesPackFallback");
  const add = (r: Omit<Rate, "businessId" | "createdAt">) => {
    saveRate(base.bid, r);
    setRates((rs) => [...(rs && rs !== "error" ? rs : []), { ...r, businessId: base.bid, createdAt: Date.now() }]);
  };
  const checkDay = (d: string) => (!d ? t("ratesPickDate") : minDay && d < minDay ? t("ratesClosedBefore", { min: nice(minDay) }) : "");

  const saveChange = () => {
    const p = parseRupees(amount);
    if (p == null) return setError(t("ratesEnterRate"));
    const bad = checkDay(from);
    if (bad) return setError(bad);
    add({ itemId: item.id, packSizeId: packId, amount: p, effectiveFrom: from });
    setAmount("");
    toast.success(t("ratesSaved", { pack: packLabel(packId), amount: formatPaise(p), date: nice(from) }));
  };
  const saveDay = () => {
    const p = parseRupees(dayAmount);
    if (!days.length) return setDayError(t("ratesPickDay"));
    if (p == null) return setDayError(t("ratesEnterDayRate"));
    const bad = checkDay(dayFrom);
    if (bad) return setDayError(bad);
    add({ itemId: item.id, packSizeId: packId, amount: p, effectiveFrom: dayFrom, weekdays: [...days].sort() });
    setDayAmount("");
    toast.success(t("ratesDaySaved", { pack: packLabel(packId), amount: formatPaise(p), days: dayNames(days), date: nice(dayFrom) }));
  };
  const stopDay = (packSizeId: string, wd: number) => {
    const start = minDay && today < minDay ? minDay : today;
    add({ itemId: item.id, packSizeId, amount: 0, effectiveFrom: start, weekdays: [wd], cleared: true });
    toast.success(t("ratesDayStopped", { day: dayName(wd), date: nice(start) }));
  };

  return (
    <>
      {head}
      {items.length > 1 && (
        <Select aria-label={t("ratesItem")} value={item.id} onChange={(e) => setParams({ item: e.target.value }, { replace: true })}>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </Select>
      )}
      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <div className="flex flex-col gap-4">
          <StepCard title={t("ratesCurrent")}>
            <ul className="flex flex-col divide-y divide-border">
              {item.packSizes.map((p) => {
                const special = dayRatesOn(mine, item.id, p.id, today);
                const general = mine.filter((r) => r.packSizeId === p.id && !r.weekdays?.length && r.effectiveFrom <= today).sort((a, b) => (isNewerRate(a, b) ? -1 : 1))[0];
                return (
                  <li key={p.id} className="flex flex-col gap-1 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-body font-semibold">{p.label}</span>
                      <span className="text-body font-bold tabular-nums">{general ? formatPaise(general.amount) : t("ratesNoRate")}</span>
                    </div>
                    {Object.entries(special).map(([wd, v]) => (
                      <div key={wd} className="flex items-center justify-between gap-3 text-caption text-muted-foreground">
                        <span>{t("ratesOnDay", { day: dayName(Number(wd)) })}</span>
                        <span className="flex items-center gap-2"><span className="tabular-nums">{formatPaise(v)}</span><Button size="sm" variant="outline" onClick={() => stopDay(p.id, Number(wd))}>{t("ratesStop")}</Button></span>
                      </div>
                    ))}
                  </li>
                );
              })}
            </ul>
          </StepCard>

          <StepCard title={t("ratesChangeTitle")} hint={t("ratesChangeHint")}>
            <FormField label={t("ratesPackSize")}>
              <Select value={packId} onChange={(e) => setPack(e.target.value)}>
                {item.packSizes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label={t("ratesNewRate")} error={error}>
                <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
              </FormField>
              <FormField label={t("ratesEffectiveFrom")}>
                <Input type="date" min={minDay} value={from} onChange={(e) => { setFrom(e.target.value); setError(""); }} />
              </FormField>
            </div>
            <Button size="lg" onClick={saveChange}>{t("ratesSaveChange")}</Button>
          </StepCard>

          <StepCard title={t("ratesDayTitle")} hint={t("ratesDayHint")}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-body font-semibold">{t("ratesUseDay")}</span>
              <Toggle label={t("ratesUseDay")} checked={dayOn || hasDayRates} onChange={setDayOn} />
            </div>
            {(dayOn || hasDayRates) && (
              <>
                <p className="text-caption text-muted-foreground">{t("ratesDayExplain", { pack: packLabel(packId) })}</p>
                <ChipGroup label={t("ratesDays")}>
                  {DAYS.map((d) => (
                    <Chip key={d} small selected={days.includes(d)} onClick={() => { setDayError(""); setDays((x) => (x.includes(d) ? x.filter((n) => n !== d) : [...x, d])); }}>{dayName(d)}</Chip>
                  ))}
                </ChipGroup>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label={t("ratesRateOnDays")} error={dayError}>
                    <Input inputMode="decimal" placeholder="₹ 0" value={dayAmount} onChange={(e) => { setDayAmount(e.target.value); setDayError(""); }} />
                  </FormField>
                  <FormField label={t("ratesEffectiveFrom")}>
                    <Input type="date" min={minDay} value={dayFrom} onChange={(e) => { setDayFrom(e.target.value); setDayError(""); }} />
                  </FormField>
                </div>
                <Button size="lg" variant="outline" onClick={saveDay}>{t("ratesSaveDay")}</Button>
              </>
            )}
          </StepCard>
        </div>

        <StepCard title={t("ratesHistory")}>
          {history.length === 0 && <p className="text-caption text-muted-foreground">{t("ratesNoHistory")}</p>}
          <ul className="flex flex-col divide-y divide-border">
            {history.map((r, i) => {
              const current = !r.weekdays?.length && r.effectiveFrom <= today && history.find((x) => x.packSizeId === r.packSizeId && !x.weekdays?.length && x.effectiveFrom <= today) === r;
              return (
                <li key={i} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-body font-semibold">
                      {packLabel(r.packSizeId)} · {r.weekdays?.length ? (r.cleared ? t("ratesStoppedRate", { days: dayNames(r.weekdays) }) : `${dayNames(r.weekdays)} ${formatPaise(r.amount)}`) : formatPaise(r.amount)}
                    </span>
                    <span className="block text-caption text-muted-foreground">{t("ratesFrom", { date: nice(r.effectiveFrom) })}</span>
                  </span>
                  {current && <StatusChip tone="success">{t("ratesCurrentChip")}</StatusChip>}
                  {r.effectiveFrom > today && <StatusChip tone="pending">{t("ratesUpcoming")}</StatusChip>}
                </li>
              );
            })}
          </ul>
          <p className="text-caption text-muted-foreground">{t("ratesMidMonth")}</p>
        </StepCard>
      </div>
    </>
  );
}
