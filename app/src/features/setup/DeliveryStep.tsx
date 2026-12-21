import { formatMinutes, minToTime, timeToMin, type DeliverySettings, type ShiftWindow } from "@doordelee/shared";
import { useEffect, useState } from "react";
import { FormField } from "@/components/app/FormField";
import { Select } from "@/components/app/SelectField";
import { Toggle } from "@/components/app/Toggle";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { StepCard } from "./WizardLayout";
import { saveDelivery } from "./data";
import { DAYS, describeDays } from "./days";
import type { StepProps } from "./steps";


export default function DeliveryStep({ data, patch, register: registerNext }: StepProps) {
  const [s, setS] = useState<DeliverySettings>(data.business.delivery);
  const [error, setError] = useState("");

  useEffect(() => {
    registerNext(() => {
      if (!s.days.length) return (setError("Pick at least one delivery day"), false);
      for (const w of [s.shifts.morning, s.shifts.evening]) {
        if (w.on && w.toMin <= w.fromMin) return (setError("The end time must be after the start time"), false);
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
      <StepCard title="Delivery days" hint={describeDays(s.days)}>
        <div className="flex gap-2" role="group" aria-label="Delivery days">
          {DAYS.map((d) => {
            const on = s.days.includes(d.n);
            return (
              <button
                key={d.n}
                type="button"
                aria-pressed={on}
                aria-label={d.name}
                onClick={() => { setError(""); setS((x) => ({ ...x, days: on ? x.days.filter((n) => n !== d.n) : [...x.days, d.n].sort() })); }}
                className={cn(
                  "grid size-11 place-items-center rounded-[12px] border-[1.5px] text-label font-bold outline-none focus-visible:outline-3 focus-visible:outline-success-bg",
                  on ? "border-2 border-primary bg-success-bg text-primary" : "border-border bg-surface text-muted-foreground",
                )}
              >
                {d.letter}
              </button>
            );
          })}
        </div>
        {error && <p className="text-caption text-danger">{error}</p>}
      </StepCard>

      <StepCard title="Delivery time window">
        <div className="grid grid-cols-2 gap-3">
          {time("From", s.shifts.morning.fromMin, (m) => shift("morning", { fromMin: m }))}
          {time("Until", s.shifts.morning.toMin, (m) => shift("morning", { toMin: m }))}
        </div>
      </StepCard>

      <StepCard title="Cutoff for customer changes" hint="After this time the order is locked and shows Contact vendor">
        {time("Cutoff time", s.cutoffMin, (m) => setS((x) => ({ ...x, cutoffMin: m })))}
        <FormField label="Applies to">
          <Select value={s.cutoffApplies} onChange={(e) => setS((x) => ({ ...x, cutoffApplies: e.target.value as DeliverySettings["cutoffApplies"] }))}>
            <option value="nightBefore">The night before</option>
            <option value="sameDay">The same morning</option>
          </Select>
        </FormField>
      </StepCard>

      <StepCard>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-row font-bold">Morning shift</p>
            <p className="text-caption text-muted-foreground">{formatMinutes(s.shifts.morning.fromMin)} to {formatMinutes(s.shifts.morning.toMin)}</p>
          </div>
          <Toggle label="Morning shift" checked={s.shifts.morning.on} onChange={(on) => shift("morning", { on })} />
        </div>
        <hr className="border-border" />
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-row font-bold">Evening shift</p>
            <p className="text-caption text-muted-foreground">
              {s.shifts.evening.on ? `${formatMinutes(s.shifts.evening.fromMin)} to ${formatMinutes(s.shifts.evening.toMin)}` : "Turn on if you also deliver in the evening"}
            </p>
          </div>
          <Toggle label="Evening shift" checked={s.shifts.evening.on} onChange={(on) => shift("evening", { on })} />
        </div>
        {s.shifts.evening.on && (
          <div className="grid grid-cols-2 gap-3">
            {time("Evening from", s.shifts.evening.fromMin, (m) => shift("evening", { fromMin: m }))}
            {time("Evening until", s.shifts.evening.toMin, (m) => shift("evening", { toMin: m }))}
          </div>
        )}
      </StepCard>
    </div>
  );
}
