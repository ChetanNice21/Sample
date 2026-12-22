import { DEFAULT_CUTOFF, MAX_PACKS, firstOpenDay, formatMinutes, formatPaise, formatQty, isOpenForChanges, rateOn, today } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Phone, Plus, Send, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { FormField } from "@/components/app/FormField";
import { QuantityStepper } from "@/components/app/QuantityStepper";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { whatsappUrl } from "@/features/setup/share";
import { useCustomer } from "./context";
import { cancelOneTimeOrder, cancelPlanChange, placeOneTimeOrder, savePlanChange, useOneTimeOrders } from "./data";
import { planOn } from "./plan";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";
const short = (d: string) => format(parseISO(d), "EEE d MMM");
const plusDays = (d: string, n: number) => format(addDays(parseISO(d), n), "yyyy-MM-dd");

/**
 * C4: change the regular plan from a date, or order something once. Both go through the same IST cutoff as a change to
 * tomorrow's order: the app checks it here and the rules refuse the write after it. After the cutoff the screen says
 * who to call. A plan change is a new plan doc from the chosen date (history stays); a one-time order is an extra on
 * that day's delivery, billed at that day's rate only once delivered.
 */
export default function OrderPage() {
  const { uid, vendor: v, now } = useCustomer();
  const cutoff = v.profile?.cutoff ?? DEFAULT_CUTOFF;
  const earliest = firstOpenDay(cutoff, now);
  const day = today(undefined, now);
  const current = planOn(v.plans, earliest);
  const lines = (current?.items ?? []).flatMap((l) => {
    const item = v.items.find((i) => i.id === l.itemId);
    const pack = item?.packSizes.find((p) => p.id === l.packSizeId);
    return item && pack ? [{ key: `${l.itemId}:${l.packSizeId}`, itemId: l.itemId, packSizeId: l.packSizeId, name: item.name, unit: item.unit, step: pack.qty, packs: l.qty }] : [];
  });
  const [packs, setPacks] = useState<Record<string, number>>({});
  const [from, setFrom] = useState(earliest);
  const [busy, setBusy] = useState(false);
  const planOpen = isOpenForChanges(from, cutoff, now);
  const packsOf = (k: string, d: number) => packs[k] ?? d;
  const planChanged = lines.some((l) => packsOf(l.key, l.packs) !== l.packs);
  const planLines = lines.filter((l) => packsOf(l.key, l.packs) > 0).map((l) => ({ itemId: l.itemId, packSizeId: l.packSizeId, qty: packsOf(l.key, l.packs) }));

  // One-time order
  // Only items the vendor flagged on-demand can be ordered once (regular items go in the plan above).
  const sellable = v.items.filter((i) => i.active && i.kind === "onDemand" && i.packSizes.length > 0);
  const [itemId, setItemId] = useState("");
  const item = sellable.find((i) => i.id === itemId) ?? sellable[0];
  const [packId, setPackId] = useState("");
  const pack = item?.packSizes.find((p) => p.id === packId) ?? item?.packSizes[0];
  const [qty, setQty] = useState(1);
  const [on, setOn] = useState(plusDays(earliest, 0));
  const orders = useOneTimeOrders(v.bid, uid, day);
  const orderOpen = isOpenForChanges(on, cutoff, now);
  const rate = item && pack ? rateOn(v.rates, item.id, pack.id, on) : null;

  const futurePlans = v.plans.filter((p) => p.effectiveFrom > day && (p as { by?: string }).by === "customer");

  const closedToast = () => toast.error(`Changes for that day are closed${cutoff ? ` (${formatMinutes(cutoff.cutoffMin)})` : ""}.${v.profile?.phone ? " Please call the vendor." : ""}`);
  const savePlan = async () => {
    if (!current) return;
    setBusy(true);
    try {
      await savePlanChange(v, uid, from, current, planLines);
      toast.success(`New plan saved from ${short(from)}`);
      setPacks({});
    } catch {
      closedToast();
    }
    setBusy(false);
  };
  const place = async () => {
    if (!item || !pack) return;
    setBusy(true);
    try {
      await placeOneTimeOrder(v, uid, { date: on, itemId: item.id, packSizeId: pack.id, packs: qty });
      toast.success(`Ordered for ${short(on)}`);
    } catch {
      closedToast();
    }
    setBusy(false);
  };

  const phone = v.profile?.phone;
  const waText = `Hello ${v.name}, I would like to change my order.`;
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <header className="flex items-center gap-3">
        <Link to={`/c/home?v=${v.bid}`} aria-label="Back" className="grid size-11 place-items-center rounded-full hover:bg-surface2">
          <ArrowLeft className="size-6" />
        </Link>
        <div>
          <h1 className="font-display text-heading leading-tight">Change my order</h1>
          <p className="text-caption text-muted-foreground">{v.name}</p>
        </div>
      </header>

      <section className={card} aria-label="Regular plan">
        <div>
          <h2 className="font-display text-section">Regular plan</h2>
          <p className="text-caption text-muted-foreground">Changes your regular order from a date you choose</p>
        </div>
        {!current || lines.length === 0 ? (
          <p className="text-caption text-muted-foreground">{v.name} has not set up a regular order for you yet. Ask them to add one.</p>
        ) : (
          <>
            {lines.map((l) => (
              <div key={l.key} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-row font-bold">{l.name}</p>
                  <p className="text-caption text-muted-foreground">Now {formatQty(l.packs * l.step)} {l.unit}</p>
                </div>
                <QuantityStepper label={l.name} solidPlus value={packsOf(l.key, l.packs) * l.step} step={l.step} min={0} max={MAX_PACKS * l.step} unit={l.unit} onChange={(q) => setPacks((p) => ({ ...p, [l.key]: Math.round(q / l.step) }))} />
              </div>
            ))}
            <FormField label="Starting from" error={!planOpen ? `Changes for ${short(from)} closed at ${formatMinutes(cutoff.cutoffMin)}. Pick a later date or call the vendor.` : undefined}>
              <Input type="date" min={earliest} value={from} onChange={(e) => setFrom(e.target.value || earliest)} />
            </FormField>
            <Button size="lg" block disabled={busy || !planChanged || !planOpen || planLines.length === 0} onClick={() => void savePlan()}>Save new plan</Button>
          </>
        )}
        {futurePlans.map((p) => (
          <div key={p.effectiveFrom} className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-label font-semibold">New plan from {short(p.effectiveFrom)}</span>
            {isOpenForChanges(p.effectiveFrom, cutoff, now) && (
              <Button variant="outline" size="sm" onClick={() => cancelPlanChange(v.bid, `${v.customerId}_${p.effectiveFrom}`).catch(closedToast)}>Cancel</Button>
            )}
          </div>
        ))}
      </section>

      <section className={card} aria-label="One-time order">
        <div>
          <h2 className="font-display text-section">One-time order</h2>
          <p className="text-caption text-muted-foreground">For items you order now and then, up to {MAX_PACKS} packs a time</p>
        </div>
        {!item || !pack ? (
          <p className="text-caption text-muted-foreground">{v.name} has no items you can order once yet.</p>
        ) : (
          <>
            {sellable.length > 1 && (
              <Select aria-label="Item" value={item.id} onChange={(e) => { setItemId(e.target.value); setPackId(""); }}>
                {sellable.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </Select>
            )}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                {item.packSizes.length > 1 ? (
                  <Select aria-label="Pack size" value={pack.id} onChange={(e) => setPackId(e.target.value)}>
                    {item.packSizes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </Select>
                ) : (
                  <p className="text-row font-bold">{item.name} {pack.label}</p>
                )}
                <p className="text-caption text-muted-foreground">{rate != null ? `${formatPaise(rate)} each` : "Price set by the vendor"}</p>
              </div>
              <QuantityStepper label="Packs" solidPlus value={qty} step={1} min={1} max={MAX_PACKS} onChange={setQty} />
            </div>
            <FormField label="Deliver on" error={!orderOpen ? `Orders for ${short(on)} closed at ${formatMinutes(cutoff.cutoffMin)}.` : undefined}>
              <Input type="date" min={earliest} value={on} onChange={(e) => setOn(e.target.value || earliest)} />
            </FormField>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-row font-bold">Adds to {format(parseISO(on), "MMMM")} bill</span>
              <span data-num className="text-row font-bold">{rate != null ? formatPaise(rate * qty) : "-"}</span>
            </div>
            <Button size="lg" block variant="secondary" disabled={busy || !orderOpen} onClick={() => void place()}><Plus aria-hidden /> Place order</Button>
          </>
        )}
        {orders.length > 0 && (
          <ul className="flex flex-col gap-2 border-t border-border pt-3" aria-label="Your one-time orders">
            {orders.map((o) => {
              const it = v.items.find((i) => i.id === o.itemId);
              const pk = it?.packSizes.find((p) => p.id === o.packSizeId);
              return (
                <li key={o.id} className="flex items-center justify-between gap-3 text-label font-semibold">
                  <span>{short(o.date)} · {o.packs} × {it?.name ?? "Item"} {pk?.label ?? ""}</span>
                  {isOpenForChanges(o.date, cutoff, now) && (
                    <Button variant="outline" size="icon-sm" aria-label="Cancel this order" onClick={() => cancelOneTimeOrder(v.bid, o.id).catch(closedToast)}><X /></Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-caption text-muted-foreground">Orders after {formatMinutes(cutoff.cutoffMin)} the night before are locked. Use Contact vendor.</p>
      <div className="grid grid-cols-2 gap-3">
        <a href={phone ? `tel:${phone}` : undefined} aria-disabled={!phone} className="flex h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-border font-bold aria-disabled:opacity-45">
          <Phone className="size-5" aria-hidden /> Call
        </a>
        <a href={phone ? whatsappUrl(waText, phone) : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!phone} className="flex h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-border font-bold aria-disabled:opacity-45">
          <Send className="size-5" aria-hidden /> WhatsApp
        </a>
      </div>
    </div>
  );
}
