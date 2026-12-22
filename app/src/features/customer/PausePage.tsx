import { DEFAULT_CUTOFF, MAX_PAUSE_DAYS, firstOpenDay, formatMinutes, isOpenForChanges, planPauses } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Pause } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { FormField } from "@/components/app/FormField";
import { Toggle } from "@/components/app/Toggle";
import { vendorStyle } from "@/components/app/vendor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useCustomer } from "./context";
import { cancelPause, createPause } from "./data";

const plusDays = (d: string, n: number) => format(addDays(parseISO(d), n), "yyyy-MM-dd");
const short = (d: string) => format(parseISO(d), "EEE d MMM");

/** C3: pause a date range for one vendor, or for all of them as separate pauses. Until the cutoff of the first paused day. */
export default function PausePage() {
  const { t } = useTranslation("customer");
  const { uid, vendors, vendor, now } = useCustomer();
  const navigate = useNavigate();
  const cutoff = vendor.profile?.cutoff ?? DEFAULT_CUTOFF;
  const earliest = firstOpenDay(cutoff, now);
  const [from, setFrom] = useState(earliest);
  const [to, setTo] = useState(plusDays(earliest, 2));
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const targets = all ? vendors : [vendor];
  // One plan for one vendor or all of them: each vendor's own cutoff, 90-day limit, and no second pause for a range already paused.
  const plan = planPauses(targets.map((v) => ({ bid: v.bid, customerId: v.customerId, cutoff: v.profile?.cutoff, pauses: v.pauses })), from, to, now);
  const valid = plan.error !== "invalid";
  const days = plan.days;
  const tooLong = plan.error === "tooLong";
  const nameOf = (bid: string) => vendors.find((v) => v.bid === bid)?.name ?? bid;
  const late = targets.filter((v) => plan.late.includes(v.bid));
  const ok = targets.filter((v) => plan.create.some((c) => c.bid === v.bid));
  const canSave = valid && !tooLong && ok.length > 0 && !busy;

  const confirm = async () => {
    setBusy(true);
    const writes = ok.map((v) => createPause(v, uid, from, to));
    // Offline writes only finish once the connection is back, so do not wait for them.
    const online = navigator.onLine;
    const results = online ? await Promise.allSettled(writes) : [];
    writes.forEach((w) => w.catch(() => {}));
    const failed = results.flatMap((r, i) => (r.status === "rejected" ? [ok[i]!.name] : []));
    if (failed.length) {
      toast.error(t("pauseFailed", { names: failed.join(", ") }));
      setBusy(false);
      return;
    }
    toast.success(online ? t("pauseSaved") : t("pauseSavedOffline"));
    navigate(`/c/home?v=${vendor.bid}`);
  };

  const todayIso = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  const mine = vendor.pauses.filter((p) => p.to >= todayIso).sort((a, b) => a.from.localeCompare(b.from));

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <header className="flex items-center gap-3">
        <Link to={`/c/home?v=${vendor.bid}`} aria-label={t("back")} className="grid size-11 place-items-center rounded-full hover:bg-surface2">
          <ArrowLeft className="size-6" />
        </Link>
        <div>
          <h1 className="font-display text-heading leading-tight">{t("pauseTitle")}</h1>
          <p className="text-caption text-muted-foreground">{t("pauseSub")}</p>
        </div>
      </header>

      <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
        <h2 className="font-display text-section">{vendor.name}</h2>
        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("from")}>
            <Input type="date" value={from} min={earliest} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} />
          </FormField>
          <FormField label={t("to")}>
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </FormField>
        </div>
        {valid && (
          <p role="status" className={cn("rounded-[10px] px-3.5 py-3 text-label font-bold", tooLong ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn")}>
            {tooLong
              ? t("pauseMax", { max: MAX_PAUSE_DAYS })
              : t("daysSkipped", { count: days, date: short(plusDays(to, 1)) })}
          </p>
        )}
        {plan.overlap.length > 0 && !tooLong && (
          <p className="text-caption text-muted-foreground">
            {all ? t("overlapWith", { names: plan.overlap.map(nameOf).join(", ") }) : t("overlap")}
          </p>
        )}
        {plan.already.length > 0 && !tooLong && (
          <p className="text-caption text-muted-foreground">{t("alreadyPaused", { names: plan.already.map(nameOf).join(", ") })}</p>
        )}
        {late.length > 0 && (
          <p role="alert" className="text-caption text-danger">
            {t("lateMsg", { list: late.map((v) => t("lateItem", { name: v.name, time: formatMinutes((v.profile?.cutoff ?? DEFAULT_CUTOFF).cutoffMin) })).join(", "), date: short(from) })}{" "}
            {ok.length ? t("lateOthers") : t("lateAll")}
          </p>
        )}
      </section>

      {vendors.length > 1 && (
        <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-row font-bold">{t("pauseAllTitle")}</h2>
              <p className="text-caption text-muted-foreground">{t("pauseAllSub")}</p>
            </div>
            <Toggle checked={all} onChange={setAll} label={t("pauseAllTitle")} />
          </div>
          {all && (
            <ul className="flex flex-col gap-2 border-t border-border pt-3">
              {vendors.map((v) => (
                <li key={v.bid} className="flex items-center gap-2 text-row font-semibold">
                  <span className={cn("size-2.5 rounded-full", vendorStyle(v.index).dot)} aria-hidden />
                  {v.name} · {valid ? t("dateRange", { from: format(parseISO(from), "d"), to: format(parseISO(to), "d MMM") }) : t("pickDates")}
                  {plan.late.includes(v.bid) && <span className="text-caption font-semibold text-danger">· {t("cutoffPassed")}</span>}
                  {plan.already.includes(v.bid) && <span className="text-caption font-semibold text-muted-foreground">· {t("alreadyPausedTag")}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Button size="lg" block disabled={!canSave} onClick={() => void confirm()}>
        <Pause />
        {t("confirmPause")}
      </Button>

      {mine.length > 0 && (
        <section aria-label={t("yourPausesAria")} className="flex flex-col gap-2">
          <h2 className="text-label font-bold text-muted-foreground">{t("yourPausesWith", { name: vendor.name })}</h2>
          {mine.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-[14px] border border-border bg-surface px-4 py-3">
              <span className="text-label font-semibold">{t("dateRange", { from: short(p.from), to: short(p.to) })}{p.by === "owner" ? ` · ${t("setByVendor")}` : ""}</span>
              {p.by === "customer" && isOpenForChanges(p.from, cutoff, now) && (
                <Button variant="outline" size="sm" onClick={() => cancelPause(vendor.bid, p.id).catch(() => toast.error(t("pauseCancelFail")))}>
                  {t("cancel")}
                </Button>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
