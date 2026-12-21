import type { DeliveryExtra, DeliveryLine, Item, NotDeliveredReason } from "@doordelee/shared";
import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "@/components/app/BottomSheet";
import { QuantityStepper } from "@/components/app/QuantityStepper";
import { ReasonForm } from "@/components/app/ReasonSheet";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";

type Items = (Item & { id: string })[];

/** D1: partial quantity, not delivered with a reason, an extra item, or mark as planned. Owner only. */
export function ExceptionSheet({
  open,
  onOpenChange,
  title,
  lines,
  extras,
  items,
  onPartial,
  onNotDelivered,
  onExtra,
  onAsPlanned,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  lines: DeliveryLine[];
  extras: DeliveryExtra[];
  items: Items;
  onPartial: (lines: DeliveryLine[]) => void;
  onNotDelivered: (r: NotDeliveredReason, note: string | null) => void;
  onExtra: (extras: DeliveryExtra[]) => void;
  onAsPlanned: () => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title} description="Change what was delivered, or mark an exception.">
      {open && (
        <Body
          lines={lines}
          extras={extras}
          items={items}
          onPartial={(l) => { onPartial(l); onOpenChange(false); }}
          onNotDelivered={(r, n) => { onNotDelivered(r, n); onOpenChange(false); }}
          onExtra={(e) => { onExtra(e); onOpenChange(false); }}
          onAsPlanned={() => { onAsPlanned(); onOpenChange(false); }}
        />
      )}
    </BottomSheet>
  );
}

function Card({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
      <div>
        <h3 className="font-display text-group">{title}</h3>
        <p className="text-caption text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function Body({ lines, extras, items, onPartial, onNotDelivered, onExtra, onAsPlanned }: Omit<Parameters<typeof ExceptionSheet>[0], "open" | "onOpenChange" | "title">) {
  const [qs, setQs] = useState(lines.map((l) => l.delivered ?? l.qty));
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const item = items.find((i) => i.id === itemId);
  const [packId, setPackId] = useState(item?.packSizes[0]?.id ?? "");
  const [packs, setPacks] = useState(1);
  const pack = item?.packSizes.find((p) => p.id === packId) ?? item?.packSizes[0];

  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <Card title="Partial delivery" hint="Change the quantity you actually delivered">
        {lines.map((l, i) => (
          <div key={l.itemId + l.packSizeId} className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-body font-bold">{l.itemName}</span>
            <QuantityStepper label={l.itemName} value={qs[i]!} unit={l.unit} step={l.qty >= 1 ? 0.5 : 0.25} onChange={(v) => setQs((a) => a.map((x, j) => (j === i ? v : x)))} />
          </div>
        ))}
        <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => onPartial(lines.map((l, i) => ({ ...l, delivered: qs[i] === l.qty ? null : qs[i]! })))}>
          Save partial delivery
        </Button>
      </Card>
      <Card title="Not delivered" hint="Choose a reason. It will not be billed.">
        <ReasonForm onConfirm={onNotDelivered} />
      </Card>
      {items.length > 0 && pack && item && (
        <Card title="Add an extra item" hint="For something the customer asked for on the spot">
          <div className="grid grid-cols-2 gap-2">
            <Select aria-label="Item" value={itemId} onChange={(e) => { setItemId(e.target.value); setPackId(items.find((i) => i.id === e.target.value)?.packSizes[0]?.id ?? ""); }}>
              {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </Select>
            <Select aria-label="Pack size" value={pack.id} onChange={(e) => setPackId(e.target.value)}>
              {item.packSizes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </div>
          <QuantityStepper label="Extra packs" value={packs} step={1} min={1} onChange={setPacks} />
          <Button
            variant="secondary"
            className="bg-success-bg text-primary"
            onClick={() => onExtra([...extras, { itemId: item.id, itemName: item.name, unit: item.unit, packSizeId: pack.id, packLabel: pack.label, packs, qty: Math.round(packs * pack.qty * 1000) / 1000 }])}
          >
            <Plus aria-hidden /> Add to today's bill
          </Button>
        </Card>
      )}
      <Button size="lg" onClick={onAsPlanned}>
        <Check aria-hidden /> Mark delivered as planned
      </Button>
    </div>
  );
}
