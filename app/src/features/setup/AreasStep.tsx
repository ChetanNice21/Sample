import { ArrowDown, ArrowUp, Info, Pencil, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { FormField } from "@/components/app/FormField";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { refreshJoinCodeAreas } from "@/lib/join";
import { StepCard } from "./WizardLayout";
import { saveAreas, track, type AreaDraft } from "./data";
import type { StepProps } from "./steps";

type Draft = AreaDraft & { key: string };
const KINDS = [
  { value: "society", label: "Society or apartments" },
  { value: "houses", label: "Houses, row houses, plots" },
] as const;
const newId = () => crypto.randomUUID().slice(0, 8);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function AreasStep({ data, patch, register: registerNext }: StepProps) {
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
    if (!n) return setNameError("Enter a name");
    if (areas.some((a) => same(a.name, n))) return setNameError("You already added this area");
    setAreas((a) => [...a, { key: newId(), kind, name: n, wings: [] }]);
    setName("");
    setNameError("");
  };
  const addWing = (key: string) => {
    const w = wing.trim();
    if (!w) return setWingError("Enter a name");
    const area = areas.find((a) => a.key === key)!;
    if (area.wings.some((x) => same(x.name, w))) return setWingError("This wing is already added");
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
      <StepCard title="Add an area" hint="Choose what kind of place it is">
        <SegmentedControl label="Kind of place" options={KINDS} value={kind} onChange={setKind} />
        <FormField label={kind === "society" ? "Name of the society or area" : "Name of the area"} error={nameError}>
          <Input
            placeholder="e.g. the name your customers use"
            value={name}
            onChange={(e) => { setName(e.target.value); setNameError(""); }}
            onKeyDown={(e) => e.key === "Enter" && addArea()}
          />
        </FormField>
        <Button variant="secondary" className="bg-success-bg text-primary" onClick={addArea}>
          <Plus aria-hidden /> Add area
        </Button>
      </StepCard>

      {areas.map((a) => (
        <StepCard key={a.key}>
          <div className="flex items-start justify-between gap-3">
            {editing === a.key ? (
              <Input
                aria-label="Area name"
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
                <p className="text-caption text-muted-foreground">{a.kind === "society" ? "Society or apartments" : "Houses, row houses, plots · no wing needed"}</p>
              </div>
            )}
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(editing === a.key ? null : a.key)}>
                <Pencil aria-hidden /> Edit
              </Button>
              <Button size="icon-sm" variant="destructive" aria-label={`Remove ${a.name}`} onClick={() => setAreas((all) => all.filter((x) => x.key !== a.key))}>
                <X />
              </Button>
            </div>
          </div>

          {a.kind === "society" && (
            <>
              {a.wings.length === 0 ? (
                <p className="flex items-start gap-2.5 rounded-[12px] bg-success-bg p-3 text-label font-semibold text-success">
                  <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
                  No wings or buildings yet. Skip this if the society has none.
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2" aria-label={`Wings of ${a.name}`}>
                  {a.wings.map((w) => (
                    <li key={w.id} className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-surface2 pr-1 pl-4 text-label font-semibold">
                      {w.name}
                      <button
                        type="button"
                        aria-label={`Remove wing ${w.name}`}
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
                  <FormField label="Wing or building name" error={wingError}>
                    <Input
                      autoFocus
                      placeholder="e.g. A, Tower 1, Rose Building"
                      value={wing}
                      onChange={(e) => { setWing(e.target.value); setWingError(""); }}
                      onKeyDown={(e) => e.key === "Enter" && addWing(a.key)}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <Button onClick={() => addWing(a.key)}>Add</Button>
                    <Button variant="outline" onClick={() => { setWingFor(null); setWing(""); setWingError(""); }}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => { setWingFor(a.key); setWing(""); }}>
                  <Plus aria-hidden /> Add wing / building
                </Button>
              )}
              <p className="text-caption text-muted-foreground">You add wings one by one. Flats are not created here. You enter the flat number when you add each customer.</p>
            </>
          )}
          {a.kind === "houses" && (
            <p className="text-caption text-muted-foreground">After you add an area of this type, you enter the house or plot number and a landmark with each customer.</p>
          )}
        </StepCard>
      ))}

      {!societies.length && areas.length === 0 && (
        <StepCard title="Houses, row houses and plots" hint="No wing needed">
          <p className="text-body">After you add an area of this type, you enter the house or plot number and a landmark with each customer.</p>
        </StepCard>
      )}

      <StepCard title="Route order" hint="Put areas in the order you walk them">
        {areas.length < 2 ? (
          <p className="rounded-[12px] border-[1.5px] border-dashed border-border px-4 py-5 text-center text-body text-muted-foreground">Add two or more areas to set the order.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {areas.map((a, i) => (
              <li key={a.key} className="flex items-center gap-3 rounded-[12px] border border-border bg-surface px-3 py-2">
                <span className="grid size-7 place-items-center rounded-full bg-surface2 text-label font-bold" aria-hidden>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-body font-semibold">{a.name}</span>
                <Button size="icon-sm" variant="outline" aria-label={`Move ${a.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button size="icon-sm" variant="outline" aria-label={`Move ${a.name} down`} disabled={i === areas.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              </li>
            ))}
          </ol>
        )}
      </StepCard>
    </div>
  );
}
