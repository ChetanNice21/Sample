import { formatMinutes, minToTime, timeToMin, type DeliverySettings, type ShiftWindow } from "@doordelee/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/components/app/FormField";
import { Select } from "@/components/app/SelectField";
import { Toggle } from "@/components/app/Toggle";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { StepCard } from "./WizardLayout";
import { saveDelivery } from "./data";
import { DAYS, dayLetter, dayName, describeDays } from "./days";
import type { StepProps } from "./steps";


export default function DeliveryStep({ data, patch, register: registerNext }: StepProps) {
  const { t } = useTranslation("setup");
  const [s, setS] = useState<DeliverySettings>(data.business.delivery);
  const [error, setError] = useState("");

  useEffect(() => {
    registerNext(() => {
      if (!s.days.length) return (setError(t("errDays")), false);
      for (const w of [s.shifts.morning, s.shifts.evening]) {
        if (w.on && w.toMin <= w.fromMin) return (setError(t("errTime")), false);
      }
      saveDelivery(data.bid, data.business, s);
      patch({ business: { delivery: s } });
      return true;
    });
  });

  const shift = (k: "morning" | "evening", p: Partial<ShiftWindow>) => {
    setError("");
    setS((x) => ({ ...x, shifts: { ...x.shifts, [k]: { ...x.shifts[k], ...p } } }));
  };
  const time = (label: string, min: number, onChange: (m: number) => void) => (
    <FormField label={label}>
      <Input type="time" value={minToTime(min)} onChange={(e) => { const m = timeToMin(e.target.value); if (m != null) onChange(m); }} />
    </FormField>
  );

  return (
    <div className="flex flex-col gap-4">
      <StepCard title={t("deliveryDays")} hint={describeDays(s.days)}>
        <div className="flex gap-2" role="group" aria-label={t("deliveryDays")}>
          {DAYS.map((d) => {
            const on = s.days.includes(d.n);
            return (
              <button
                key={d.n}
                type="button"
                aria-pressed={on}
                aria-label={dayName(d.n)}
                onClick={() => { setError(""); setS((x) => ({ ...x, days: on ? x.days.filter((n) => n !== d.n) : [...x.days, d.n].sort() })); }}
                className={cn(
                  "grid size-11 place-items-center rounded-[12px] border-[1.5px] text-label font-bold outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
                  on ? "border-2 border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted-foreground",
                )}
              >
                {dayLetter(d.n)}
              </button>
            );
          })}
        </div>
        {error && <p className="text-caption text-danger">{error}</p>}
      </StepCard>

      <StepCard title={t("timeWindow")}>
        <div className="grid grid-cols-2 gap-3">
          {time(t("from"), s.shifts.morning.fromMin, (m) => shift("morning", { fromMin: m }))}
          {time(t("until"), s.shifts.morning.toMin, (m) => shift("morning", { toMin: m }))}
        </div>
      </StepCard>

      <StepCard title={t("cutoffTitle")} hint={t("cutoffHint")}>
        {time(t("cutoffTime"), s.cutoffMin, (m) => setS((x) => ({ ...x, cutoffMin: m })))}
        <FormField label={t("appliesTo")}>
          <Select value={s.cutoffApplies} onChange={(e) => setS((x) => ({ ...x, cutoffApplies: e.target.value as DeliverySettings["cutoffApplies"] }))}>
            <option value="nightBefore">{t("nightBefore")}</option>
            <option value="sameDay">{t("sameDay")}</option>
          </Select>
        </FormField>
      </StepCard>

      <StepCard>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-row font-bold">{t("morningShift")}</p>
            <p className="text-caption text-muted-foreground">{t("timeRange", { from: formatMinutes(s.shifts.morning.fromMin), to: formatMinutes(s.shifts.morning.toMin) })}</p>
          </div>
          <Toggle label={t("morningShift")} checked={s.shifts.morning.on} onChange={(on) => shift("morning", { on })} />
        </div>
        <hr className="border-border" />
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-row font-bold">{t("eveningShift")}</p>
            <p className="text-caption text-muted-foreground">
              {s.shifts.evening.on ? t("timeRange", { from: formatMinutes(s.shifts.evening.fromMin), to: formatMinutes(s.shifts.evening.toMin) }) : t("turnOnEvening")}
            </p>
          </div>
          <Toggle label={t("eveningShift")} checked={s.shifts.evening.on} onChange={(on) => shift("evening", { on })} />
        </div>
        {s.shifts.evening.on && (
          <div className="grid grid-cols-2 gap-3">
            {time(t("eveningFrom"), s.shifts.evening.fromMin, (m) => shift("evening", { fromMin: m }))}
            {time(t("eveningUntil"), s.shifts.evening.toMin, (m) => shift("evening", { toMin: m }))}
          </div>
        )}
      </StepCard>
    </div>
  );
}
