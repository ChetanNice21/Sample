import { parsePackQty, parseRupees } from "@doordelee/shared";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/app/BottomSheet";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { StepCard } from "./WizardLayout";
import { saveCustomUnits, saveItems, type ItemDraft } from "./data";
import type { StepProps } from "./steps";
import { BASE_UNITS, ITEM_TEMPLATES, QUICK_CUSTOM_UNITS } from "./templates";

type PackRow = { id: string; label: string; rupees: string };
type Row = {
  id: string;
  templateKey: string | null;
  name: string;
  unit: string;
  kind: "recurring" | "onDemand";
  packs: PackRow[];
};

const newId = () => crypto.randomUUID().slice(0, 8);
const emptyPack = (label = ""): PackRow => ({ id: newId(), label, rupees: "" });
const KINDS = [
  { value: "recurring", label: "Recurring" },
  { value: "onDemand", label: "On-demand" },
] as const;

export default function ItemsStep({ data, patch, register: registerNext }: StepProps) {
  const [rows, setRows] = useState<Row[]>(() =>
    data.items.map((i) => ({
      id: i.id,
      templateKey: i.templateKey,
      name: i.name,
      unit: i.unit,
      kind: i.kind,
      packs: i.packSizes.map((p) => ({ id: p.id, label: p.label, rupees: String((data.rates[`${i.id}:${p.id}`] ?? 0) / 100 || "") })),
    })),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [unitSheetFor, setUnitSheetFor] = useState<string | null>(null);
  const customUnits = data.business.customUnits;

  const update = (id: string, fn: (r: Row) => Row) => setRows((rs) => rs.map((r) => (r.id === id ? fn(r) : r)));
  const toggleTemplate = (key: string) => {
    const t = ITEM_TEMPLATES.find((x) => x.key === key)!;
    setRows((rs) =>
      rs.some((r) => r.id === key)
        ? rs.filter((r) => r.id !== key)
        : [...rs, { id: key, templateKey: key, name: t.name, unit: t.unit, kind: t.kind, packs: t.packs.map((l) => emptyPack(l)) }],
    );
  };
  const addOwn = () => setRows((rs) => [...rs, { id: `own_${newId()}`, templateKey: null, name: "", unit: "", kind: "recurring", packs: [emptyPack()] }]);

  useEffect(() => {
    registerNext(() => {
      const errs: Record<string, string> = {};
      const drafts: ItemDraft[] = [];
      for (const r of rows) {
        if (!r.name.trim()) errs[`${r.id}:name`] = "Give the item a name";
        if (!r.unit) errs[`${r.id}:unit`] = "Pick a unit";
        const packs = [];
        for (const p of r.packs) {
          if (!p.label.trim() && !p.rupees.trim()) continue; // empty row: ignore
          const qty = r.unit ? parsePackQty(p.label, r.unit) : null;
          const amount = parseRupees(p.rupees);
          if (qty == null) errs[`${r.id}:${p.id}:label`] = "Start with a number, like 500 ml";
          if (amount == null) errs[`${r.id}:${p.id}:rate`] = "Enter a rate";
          if (qty != null && amount != null) packs.push({ id: p.id, label: p.label.trim(), qty, amount });
        }
        if (!packs.length && !errs[`${r.id}:${r.packs[0]?.id}:label`]) errs[`${r.id}:packs`] = "Add at least one pack size with a rate";
        drafts.push({ id: r.id, templateKey: r.templateKey, name: r.name.trim(), unit: r.unit, kind: r.kind, packs });
      }
      setErrors(errs);
      if (Object.keys(errs).length) return false;
      patch(saveItems(data, drafts));
      return true;
    });
  });

  const addUnit = (name: string, billLabel: string) => {
    const unit = { name, billLabel };
    const list = [...customUnits.filter((u) => u.name.toLowerCase() !== name.toLowerCase()), unit];
    saveCustomUnits(data.bid, list);
    patch({ business: { customUnits: list } });
    if (unitSheetFor) update(unitSheetFor, (r) => ({ ...r, unit: name }));
  };

  const templateRows = rows.filter((r) => r.templateKey);
  const ownRows = rows.filter((r) => !r.templateKey);

  return (
    <div className="flex flex-col gap-4">
      <ChipGroup label="Items">
        {ITEM_TEMPLATES.map((t) => (
          <Chip key={t.key} selected={rows.some((r) => r.id === t.key)} onClick={() => toggleTemplate(t.key)}>
            {t.name}
          </Chip>
        ))}
        <Chip dashed onClick={addOwn}>Add item</Chip>
      </ChipGroup>

      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        {templateRows.map((r) => (
          <StepCard key={r.id}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="min-w-0 font-display text-group">{r.name}</h2>
              <SegmentedControl className="shrink-0 [&_button]:whitespace-nowrap" label={`${r.name} kind`} options={KINDS} value={r.kind} onChange={(kind) => update(r.id, (x) => ({ ...x, kind }))} />
            </div>
            <p className="text-caption text-muted-foreground">Unit: {r.unit} · rate per pack size</p>
            <PackRows row={r} errors={errors} update={update} />
            {errors[`${r.id}:packs`] && <p className="text-caption text-danger">{errors[`${r.id}:packs`]}</p>}
            <RowActions row={r} update={update} onDelete={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} />
          </StepCard>
        ))}

        {ownRows.map((r) => (
          <StepCard key={r.id} dashed>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-group">{r.name.trim() || "Your own item"}</h2>
              <Button variant="destructive" size="icon-sm" aria-label="Delete item" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
                <Trash2 />
              </Button>
            </div>
            <FormField label="Item name" error={errors[`${r.id}:name`]}>
              <Input placeholder="e.g. Paneer, Eggs, Magazine" value={r.name} onChange={(e) => update(r.id, (x) => ({ ...x, name: e.target.value }))} />
            </FormField>
            <SegmentedControl className="[&_button]:whitespace-nowrap" label="Kind" options={KINDS} value={r.kind} onChange={(kind) => update(r.id, (x) => ({ ...x, kind }))} />
            <div className="flex flex-col gap-2">
              <span className="text-label font-semibold">Unit</span>
              <ChipGroup label="Unit">
                {BASE_UNITS.map((u) => (
                  <Chip key={u} small selected={r.unit === u} onClick={() => update(r.id, (x) => ({ ...x, unit: u }))}>{u}</Chip>
                ))}
                {customUnits.map((u) => (
                  <Chip key={u.name} small selected={r.unit === u.name} onClick={() => update(r.id, (x) => ({ ...x, unit: u.name }))}>
                    {u.name}
                    <span className="rounded-full bg-surface2 px-1.5 text-meta font-semibold">custom</span>
                  </Chip>
                ))}
                <Chip small dashed onClick={() => setUnitSheetFor(r.id)}>Add custom unit</Chip>
              </ChipGroup>
              {errors[`${r.id}:unit`] ? (
                <p className="text-caption text-danger">{errors[`${r.id}:unit`]}</p>
              ) : (
                <p className="text-caption text-muted-foreground">Custom units work for any item and any pack size.</p>
              )}
            </div>
            <PackRows row={r} errors={errors} update={update} own />
            {errors[`${r.id}:packs`] && <p className="text-caption text-danger">{errors[`${r.id}:packs`]}</p>}
            <Button variant="ghost" className="self-start px-0" onClick={() => update(r.id, (x) => ({ ...x, packs: [...x.packs, emptyPack()] }))}>
              <Plus aria-hidden /> Add pack size
            </Button>
          </StepCard>
        ))}
      </div>

      {!rows.length && <p className="text-caption text-muted-foreground">Pick the items you sell. You can skip this and add them later in Settings.</p>}

      <CustomUnitSheet open={!!unitSheetFor} onClose={() => setUnitSheetFor(null)} onAdd={addUnit} existing={customUnits.map((u) => u.name)} />
    </div>
  );
}

function PackRows({ row, errors, update, own }: { row: Row; errors: Record<string, string>; update: (id: string, fn: (r: Row) => Row) => void; own?: boolean }) {
  const setPack = (pid: string, patch: Partial<PackRow>) => update(row.id, (r) => ({ ...r, packs: r.packs.map((p) => (p.id === pid ? { ...p, ...patch } : p)) }));
  return (
    <div className="flex flex-col gap-2.5">
      {own && (
        <div className="grid grid-cols-[1fr_120px] gap-3 text-label font-semibold">
          <span>Pack size</span>
          <span>Rate</span>
        </div>
      )}
      {row.packs.map((p) => (
        <div key={p.id} className="grid grid-cols-[1fr_120px] items-start gap-3">
          <FormFieldBare error={errors[`${row.id}:${p.id}:label`]}>
            <Input
              aria-label={`${row.name || "Item"} pack size`}
              placeholder={`1 ${row.unit || "packet"}`}
              value={p.label}
              onChange={(e) => setPack(p.id, { label: e.target.value })}
              aria-invalid={!!errors[`${row.id}:${p.id}:label`]}
              className={cn(!own && "font-bold")}
            />
          </FormFieldBare>
          <FormFieldBare error={errors[`${row.id}:${p.id}:rate`]}>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-bold" aria-hidden>₹</span>
              <Input
                aria-label={`${row.name || "Item"} rate for ${p.label || "pack"}`}
                inputMode="decimal"
                value={p.rupees}
                onChange={(e) => setPack(p.id, { rupees: e.target.value })}
                aria-invalid={!!errors[`${row.id}:${p.id}:rate`]}
                className="pl-8 font-bold"
              />
            </div>
          </FormFieldBare>
        </div>
      ))}
    </div>
  );
}

function FormFieldBare({ error, children }: { error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {children}
      {error && <p className="text-caption text-danger">{error}</p>}
    </div>
  );
}

function RowActions({ row, update, onDelete }: { row: Row; update: (id: string, fn: (r: Row) => Row) => void; onDelete: () => void }) {
  return (
    <div className="grid grid-cols-[1fr_120px] gap-3">
      <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => update(row.id, (r) => ({ ...r, packs: [...r.packs, emptyPack()] }))}>
        <Plus aria-hidden /> Add pack size
      </Button>
      <Button variant="destructive" onClick={onDelete}>
        <Trash2 aria-hidden /> Delete
      </Button>
    </div>
  );
}

/** CU_m / CU_d: name, quick picks and the label printed on bills. */
function CustomUnitSheet({ open, onClose, onAdd, existing }: { open: boolean; onClose: () => void; onAdd: (name: string, billLabel: string) => void; existing: string[] }) {
  return (
    <BottomSheet open={open} onOpenChange={(o) => !o && onClose()} title="Add custom unit" description="Works for any item and any pack size.">
      <CustomUnitForm onClose={onClose} onAdd={onAdd} existing={existing} />
    </BottomSheet>
  );
}

// Mounted only while the sheet is open, so its fields start empty every time.
function CustomUnitForm({ onClose, onAdd, existing }: { onClose: () => void; onAdd: (name: string, billLabel: string) => void; existing: string[] }) {
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    const n = name.trim();
    if (!n) return setError("Enter a unit name");
    if ([...BASE_UNITS, ...existing].some((u) => u.toLowerCase() === n.toLowerCase())) return setError("That unit already exists");
    onAdd(n, label.trim() || n);
    onClose();
  };
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <FormField label="Unit name" error={error}>
        <Input placeholder="e.g. packet" value={name} maxLength={20} onChange={(e) => { setName(e.target.value); setError(""); }} />
      </FormField>
      <ChipGroup label="Quick picks">
        {QUICK_CUSTOM_UNITS.map((u) => (
          <Chip key={u} small selected={name.toLowerCase() === u} onClick={() => { setName(u); setError(""); }}>{u}</Chip>
        ))}
      </ChipGroup>
      <FormField label="Label on bills" hint="Short text printed next to the quantity. Leave blank to use the unit name.">
        <Input placeholder={name || "e.g. pkt"} value={label} maxLength={10} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
      <Button size="lg" onClick={submit}>Add unit</Button>
      <Button size="lg" variant="outline" onClick={onClose}>Cancel</Button>
    </div>
  );
}
