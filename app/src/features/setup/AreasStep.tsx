import { ArrowDown, ArrowUp, Info, Pencil, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/components/app/FormField";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { refreshJoinCodeAreas } from "@/lib/join";
import { StepCard } from "./WizardLayout";
import { saveAreas, track, type AreaDraft } from "./data";
import type { StepProps } from "./steps";

type Draft = AreaDraft & { key: string };
const newId = () => crypto.randomUUID().slice(0, 8);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function AreasStep({ data, patch, register: registerNext }: StepProps) {
  const { t } = useTranslation("setup");
  const KINDS = [
    { value: "society", label: t("kindSocietyLong") },
    { value: "houses", label: t("kindHousesLong") },
  ] as const;
  const [areas, setAreas] = useState<Draft[]>(() => data.areas.map((a) => ({ key: a.id, id: a.id, kind: a.kind, name: a.name, wings: a.wings })));
  const [kind, setKind] = useState<"society" | "houses">("society");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [wingFor, setWingFor] = useState<string | null>(null);
  const [wing, setWing] = useState("");
  const [wingError, setWingError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    registerNext(() => {
      const saved = saveAreas(data, areas);
      patch({ areas: saved });
      const code = data.business.joinCodes?.customer;
      if (code) track(refreshJoinCodeAreas(data.bid, saved.map(({ id, name, kind, wings }) => ({ id, name, kind, wings }))));
      return true;
    });
  });

  const addArea = () => {
    const n = name.trim();
    if (!n) return setNameError(t("errName"));
    if (areas.some((a) => same(a.name, n))) return setNameError(t("errAreaDup"));
    setAreas((a) => [...a, { key: newId(), kind, name: n, wings: [] }]);
    setName("");
    setNameError("");
  };
  const addWing = (key: string) => {
    const w = wing.trim();
    if (!w) return setWingError(t("errName"));
    const area = areas.find((a) => a.key === key)!;
    if (area.wings.some((x) => same(x.name, w))) return setWingError(t("errWingDup"));
    setAreas((all) => all.map((a) => (a.key === key ? { ...a, wings: [...a.wings, { id: newId(), name: w }] } : a)));
    setWing("");
    setWingError("");
    setWingFor(null);
  };
  const move = (i: number, d: -1 | 1) =>
    setAreas((a) => {
      const next = [...a];
      [next[i], next[i + d]] = [next[i + d]!, next[i]!];
      return next;
    });

  const societies = areas.filter((a) => a.kind === "society");

  return (
    <div className="flex flex-col gap-4">
      <StepCard title={t("addAnArea")} hint={t("addAreaHint")}>
        <SegmentedControl label={t("kindOfPlace")} options={KINDS} value={kind} onChange={setKind} />
        <FormField label={kind === "society" ? t("nameOfSociety") : t("nameOfArea")} error={nameError}>
          <Input
            placeholder={t("areaNamePh")}
            value={name}
            onChange={(e) => { setName(e.target.value); setNameError(""); }}
            onKeyDown={(e) => e.key === "Enter" && addArea()}
          />
        </FormField>
        <Button variant="secondary" className="bg-primary-soft text-primary" onClick={addArea}>
          <Plus aria-hidden /> {t("addArea")}
        </Button>
      </StepCard>

      {areas.map((a) => (
        <StepCard key={a.key}>
          <div className="flex items-start justify-between gap-3">
            {editing === a.key ? (
              <Input
                aria-label={t("areaNameAria")}
                defaultValue={a.name}
                autoFocus
                onBlur={(e) => {
                  const n = e.target.value.trim();
                  if (n && !areas.some((x) => x.key !== a.key && same(x.name, n))) setAreas((all) => all.map((x) => (x.key === a.key ? { ...x, name: n } : x)));
                  setEditing(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            ) : (
              <div className="min-w-0">
                <h2 className="font-display text-group break-words">{a.name}</h2>
                <p className="text-caption text-muted-foreground">{a.kind === "society" ? t("kindSocietyLong") : t("housesNoWing")}</p>
              </div>
            )}
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(editing === a.key ? null : a.key)}>
                <Pencil aria-hidden /> {t("edit")}
              </Button>
              <Button size="icon-sm" variant="destructive" aria-label={t("removeName", { name: a.name })} onClick={() => setAreas((all) => all.filter((x) => x.key !== a.key))}>
                <X />
              </Button>
            </div>
          </div>

          {a.kind === "society" && (
            <>
              {a.wings.length === 0 ? (
                <p className="flex items-start gap-2.5 rounded-[12px] bg-success-bg p-3 text-label font-semibold text-success">
                  <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
                  {t("noWings")}
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2" aria-label={t("wingsOf", { name: a.name })}>
                  {a.wings.map((w) => (
                    <li key={w.id} className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-surface2 pr-1 pl-4 text-label font-semibold">
                      {w.name}
                      <button
                        type="button"
                        aria-label={t("removeWing", { name: w.name })}
                        onClick={() => setAreas((all) => all.map((x) => (x.key === a.key ? { ...x, wings: x.wings.filter((y) => y.id !== w.id) } : x)))}
                        className="grid size-8 place-items-center rounded-full text-muted-foreground"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {wingFor === a.key ? (
                <div className="flex flex-col gap-3">
                  <FormField label={t("wingName")} error={wingError}>
                    <Input
                      autoFocus
                      placeholder={t("wingPh")}
                      value={wing}
                      onChange={(e) => { setWing(e.target.value); setWingError(""); }}
                      onKeyDown={(e) => e.key === "Enter" && addWing(a.key)}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <Button onClick={() => addWing(a.key)}>{t("add")}</Button>
                    <Button variant="outline" onClick={() => { setWingFor(null); setWing(""); setWingError(""); }}>{t("cancel")}</Button>
                  </div>
                </div>
              ) : (
                <Button variant="secondary" className="bg-primary-soft text-primary" onClick={() => { setWingFor(a.key); setWing(""); }}>
                  <Plus aria-hidden /> {t("addWing")}
                </Button>
              )}
              <p className="text-caption text-muted-foreground">{t("wingsNote")}</p>
            </>
          )}
          {a.kind === "houses" && (
            <p className="text-caption text-muted-foreground">{t("housesNote")}</p>
          )}
        </StepCard>
      ))}

      {!societies.length && areas.length === 0 && (
        <StepCard title={t("housesCardTitle")} hint={t("noWingNeeded")}>
          <p className="text-body">{t("housesNote")}</p>
        </StepCard>
      )}

      <StepCard title={t("routeOrder")} hint={t("routeOrderHint")}>
        {areas.length < 2 ? (
          <p className="rounded-[12px] border-[1.5px] border-dashed border-border px-4 py-5 text-center text-body text-muted-foreground">{t("needTwo")}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {areas.map((a, i) => (
              <li key={a.key} className="flex items-center gap-3 rounded-[12px] border border-border bg-surface px-3 py-2">
                <span className="grid size-7 place-items-center rounded-full bg-surface2 text-label font-bold" aria-hidden>{i + 1}</span>
                <span className="min-w-0 flex-1 break-words text-body font-semibold">{a.name}</span>
                <Button size="icon-sm" variant="outline" aria-label={t("moveUp", { name: a.name })} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button size="icon-sm" variant="outline" aria-label={t("moveDown", { name: a.name })} disabled={i === areas.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              </li>
            ))}
          </ol>
        )}
      </StepCard>
    </div>
  );
}
