import { today as todayKey, tomorrow as tomorrowKey, type Holiday } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Bell, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { Select } from "@/components/app/SelectField";
import { Toggle } from "@/components/app/Toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwner } from "@/features/owner/owner-context";
import { addHolidays, loadHolidays, removeHoliday, syncSheets, type HolidayRow } from "./holidays";

const nice = (d: string) => format(parseISO(d), "EEE d MMM yyyy");
const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";

/**
 * Holidays and out of stock (S3). A holiday is a no-delivery day for everyone or for one item; "out of stock today"
 * takes an item off today's sheet. Neither is billed (only delivered days are). Customers learn about it from the
 * "Holiday" / "Out of stock" row in their calendar, or from a WhatsApp notice the owner shares (no push on the free plan).
 */
export default function HolidaysPage() {
  const { base } = useOwner();
  const navigate = useNavigate();
  const today = todayKey(base.tz);
  const tomorrow = tomorrowKey(base.tz);
  const [rows, setRows] = useState<HolidayRow[] | "error" | null>(null);
  const [from, setFrom] = useState(tomorrow);
  const [to, setTo] = useState(tomorrow);
  const [scope, setScope] = useState<"all" | "item">("all");
  const [itemId, setItemId] = useState(base.items[0]?.id ?? "");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => loadHolidays(base.bid, today).then(setRows).catch(() => setRows("error")), [base.bid, today]);
  useEffect(() => {
    void load();
  }, [load]);

  const list = Array.isArray(rows) ? rows : [];
  const holidays = list.filter((r) => r.kind === "holiday");
  const stockToday = new Map(list.filter((r) => r.kind === "outOfStock" && r.date === today).map((r) => [r.itemId, r]));
  const itemName = (id: string | null) => (id ? (base.items.find((i) => i.id === id)?.name ?? "One item") : "All customers");
  const valid = from >= today && to >= from;

  const change = async (days: Promise<string[]>) => {
    setBusy(true);
    try {
      const d = await days;
      await syncSheets(base, d, today, tomorrow);
      await load();
      return true;
    } catch {
      toast.error("Could not save. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const ok = await change(addHolidays(base.bid, { from, to, itemId: scope === "item" ? itemId : null, kind: "holiday" }));
    if (ok) toast.success("No-delivery day added");
  };
  const remove = (r: HolidayRow) => change(removeHoliday(base.bid, r.id).then(() => [r.date]));
  const toggleStock = (id: string, on: boolean) => {
    const r = stockToday.get(id);
    return change(on ? addHolidays(base.bid, { from: today, to: today, itemId: id, kind: "outOfStock" }) : r ? removeHoliday(base.bid, r.id).then(() => [r.date]) : Promise.resolve([]));
  };

  const notice = () => {
    const names = base.items.filter((i) => stockToday.has(i.id)).map((i) => i.name).join(", ");
    const text = `${base.name}: ${names} is out of stock today. Sorry for the trouble. It will not be delivered or billed today.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/settings`)}><ArrowLeft /></Button>
      <h1 className="font-display text-heading">Holidays and stock</h1>
    </header>
  );
  if (rows === "error") return <>{head}<EmptyState title="Could not load holidays" body="Check your connection and try again." action={<Button onClick={() => { setRows(null); void load(); }}>Try again</Button>} /></>;

  return (
    <>
      {head}
      <div className="grid items-start gap-4 min-[1100px]:grid-cols-2">
        <section className={card} aria-label="Add a no-delivery day">
          <div>
            <h2 className="font-display text-section">Add a no-delivery day</h2>
            <p className="text-caption text-muted-foreground">Excluded from billing automatically</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From"><Input type="date" min={today} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} /></FormField>
            <FormField label="To"><Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></FormField>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-label font-semibold text-muted-foreground">Applies to</span>
            <ChipGroup label="Applies to">
              <Chip selected={scope === "all"} onClick={() => setScope("all")}>All customers</Chip>
              <Chip selected={scope === "item"} onClick={() => setScope("item")}>Only one item</Chip>
            </ChipGroup>
            {scope === "item" && (
              <Select aria-label="Item" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                {base.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </Select>
            )}
          </div>
          <Button size="lg" block disabled={!valid || busy || (scope === "item" && !itemId)} onClick={() => void add()}><Plus aria-hidden /> Add holiday</Button>
        </section>

        <div className="flex flex-col gap-4">
          <section className={card} aria-label="Upcoming">
            <h2 className="font-display text-section">Upcoming</h2>
            {rows === null ? (
              <p className="text-caption text-muted-foreground" aria-busy>Loading…</p>
            ) : holidays.length === 0 ? (
              <p className="text-caption text-muted-foreground">No holidays coming up.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {holidays.map((r: Holiday & { id: string }) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block text-row font-bold">{nice(r.date)}</span>
                      <span className="block text-caption text-muted-foreground">{r.itemId ? `${itemName(r.itemId)} only` : "All customers"}</span>
                    </span>
                    <Button size="icon-sm" variant="outline" className="text-danger" aria-label={`Remove ${nice(r.date)}`} disabled={busy} onClick={() => void remove(r)}><Trash2 /></Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={card} aria-label="Out of stock today">
            <div>
              <h2 className="font-display text-section">Out of stock today</h2>
              <p className="text-caption text-muted-foreground">Takes the item off today's sheet. It is not billed.</p>
            </div>
            <ul className="flex flex-col divide-y divide-border">
              {base.items.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="text-row font-bold">{i.name}</span>
                  <Toggle label={`${i.name} out of stock today`} checked={stockToday.has(i.id)} onChange={(v) => void toggleStock(i.id, v)} />
                </li>
              ))}
            </ul>
            <Button variant="secondary" size="lg" block disabled={stockToday.size === 0} onClick={notice}><Bell aria-hidden /> Share out-of-stock notice on WhatsApp</Button>
          </section>
        </div>
      </div>
    </>
  );
}
