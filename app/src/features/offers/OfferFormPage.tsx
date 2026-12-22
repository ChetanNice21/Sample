import { audienceCount, formatMinutes, MAX_OFFER_CUSTOMERS, istInstant, offerProblem, OFFER_COLORS, OFFER_ICONS, type OfferAudience, type OfferColor, type OfferIcon, today as todayKey, tomorrow as tomorrowKey } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Check, Clock, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { OfferBanner } from "@/components/app/OfferBanner";
import { OFFER_COLOR_LABEL, OFFER_ICON, OFFER_ICON_LABEL, OFFER_TONE } from "@/components/app/offer-style";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Select } from "@/components/app/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useOwner } from "@/features/owner/owner-context";
import { cn } from "@/lib/utils";
import { createOffer, loadMembers, type PickMember } from "./data";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";
const PAGE = 20;
const nice = (d: string) => format(parseISO(d), "EEE d MMM");
const toMinutes = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/**
 * OFC_m / OFC_d: create an offer. Text, colour and icon only (no image upload on the free plan). Audience: everyone,
 * chosen societies, or customers picked by name (up to 200). Send now or schedule: the customer app and the rules
 * both hold an offer back until its start time. Results come from one small view doc per customer.
 */
export default function OfferFormPage() {
  const { base } = useOwner();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const today = todayKey(base.tz);
  const tomorrow = tomorrowKey(base.tz);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [color, setColor] = useState<OfferColor>("amber");
  const [icon, setIcon] = useState<OfferIcon>("megaphone");
  const sellable = base.items.filter((i) => i.active && i.packSizes.length > 0);
  const [linked, setLinked] = useState(""); // "itemId:packId" or ""
  const [offerText, setOfferText] = useState("");
  const [validTill, setValidTill] = useState(tomorrow);
  const [kind, setKind] = useState<OfferAudience["kind"]>("all");
  const [areaIds, setAreaIds] = useState<string[]>([]);
  const [customerIds, setCustomerIds] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState(tomorrow);
  const [time, setTime] = useState("07:00");
  const [members, setMembers] = useState<PickMember[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    loadMembers(base.bid)
      .then((m) => live && setMembers(m))
      .catch(() => live && setMembers([]));
    return () => {
      live = false;
    };
  }, [base.bid]);

  const audience: OfferAudience = kind === "all" ? { kind } : kind === "areas" ? { kind, areaIds } : { kind, customerIds };
  const q = find.trim().toLowerCase();
  const matches = (members ?? []).filter((c) => !q || `${c.name} ${c.sub}`.toLowerCase().includes(q));
  const reach = members ? audienceCount(audience, members) : null;
  const startsAt = when === "now" ? null : istInstant(date, toMinutes(time));
  const problem = offerProblem({ title, validTill, startsAt: startsAt ?? new Date(), audience });
  const [itemId, packSizeId] = linked ? linked.split(":") : [null, null];
  const item = sellable.find((i) => i.id === itemId);
  const toggle = (list: string[], set: (l: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const send = () => {
    if (problem || busy) return;
    setBusy(true);
    createOffer(base.bid, { title, message, color, icon, itemId: item ? item.id : null, packSizeId: item ? (packSizeId ?? null) : null, offerText, validTill, audience, startsAt, reach: reach ?? 0 });
    toast.success(when === "now" ? "Offer sent" : `Offer scheduled for ${nice(date)}, ${formatMinutes(toMinutes(time))}`);
    navigate(`/o/${base.bid}/offers`);
  };

  const details = (
    <section className={card} aria-label="Offer details">
      <h2 className="font-display text-section">Offer details</h2>
      <FormField label="Title" error={title.length > 80 ? "The title is too long." : undefined}>
        <Input value={title} maxLength={90} placeholder="Sunday special: fresh chhas" onChange={(e) => setTitle(e.target.value)} />
      </FormField>
      <FormField label="Message">
        <textarea value={message} maxLength={500} rows={3} placeholder="Fresh chhas this Sunday in 500 ml packs. Order before Saturday 9 PM." onChange={(e) => setMessage(e.target.value)} className="min-h-24 w-full rounded-[10px] border-[1.5px] border-input bg-surface p-3.5 text-body outline-none focus-visible:border-2 focus-visible:border-ring focus-visible:outline-3 focus-visible:outline-success-bg" />
      </FormField>
      <div className="flex flex-col gap-2 rounded-[14px] border-[1.5px] border-dashed border-border p-3">
        <p className="text-label font-semibold">Banner colour and icon</p>
        <ChipGroup label="Colour">
          {OFFER_COLORS.map((c) => (
            <Chip key={c} small selected={color === c} onClick={() => setColor(c)}>
              <span className={cn("size-3 rounded-full border border-border", OFFER_TONE[c].dot)} aria-hidden /> {OFFER_COLOR_LABEL[c]}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Icon">
          {OFFER_ICONS.map((i) => {
            const Icon = OFFER_ICON[i];
            return (
              <Chip key={i} small selected={icon === i} onClick={() => setIcon(i)}>
                <Icon className="size-4" aria-hidden /> {OFFER_ICON_LABEL[i]}
              </Chip>
            );
          })}
        </ChipGroup>
        <p className="text-meta text-muted-foreground">Pictures need a paid plan. A colour and icon banner is used instead.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Linked item (optional)">
          <Select value={linked} onChange={(e) => setLinked(e.target.value)}>
            <option value="">No item</option>
            {sellable.flatMap((i) => i.packSizes.map((p) => <option key={`${i.id}:${p.id}`} value={`${i.id}:${p.id}`}>{i.name} {p.label}</option>))}
          </Select>
        </FormField>
        <FormField label="Offer text">
          <Input value={offerText} maxLength={80} placeholder="₹25 per 500 ml" onChange={(e) => setOfferText(e.target.value)} />
        </FormField>
      </div>
      {item && <p className="-mt-1 text-meta text-muted-foreground">Customers get an Order button that places a one-time order for this item.</p>}
      <FormField label="Valid till" error={validTill < today ? "Valid till is in the past." : undefined}>
        <Input type="date" min={today} value={validTill} onChange={(e) => setValidTill(e.target.value || tomorrow)} />
      </FormField>
    </section>
  );

  const who = (
    <section className={card} aria-label="Who gets it">
      <div>
        <h2 className="font-display text-section">Who gets it</h2>
        <p className="text-caption text-muted-foreground">Only your own customers</p>
      </div>
      <SegmentedControl label="Audience" value={kind} onChange={setKind} options={[{ value: "all", label: "All" }, { value: "areas", label: "Societies" }, { value: "customers", label: "Selected customers" }]} />
      {kind === "areas" && (
        <ChipGroup label="Societies">
          {base.areas.map((a) => <Chip key={a.id} selected={areaIds.includes(a.id)} onClick={() => toggle(areaIds, setAreaIds, a.id)}>{a.name}</Chip>)}
          {base.areas.length === 0 && <p className="text-caption text-muted-foreground">Add societies in Settings first.</p>}
        </ChipGroup>
      )}
      {kind === "customers" && (
        <div className="flex flex-col gap-2">
          <Input type="search" aria-label="Search customers" placeholder="Search by name, flat or phone" value={find} onChange={(e) => { setFind(e.target.value); setShown(PAGE); }} />
          <ul className="flex flex-col divide-y divide-border rounded-[12px] border border-border" aria-label="Customers">
            {matches.slice(0, shown).map((c) => {
              const on = customerIds.includes(c.customerId);
              return (
                <li key={c.customerId}>
                  <button type="button" aria-pressed={on} disabled={!on && customerIds.length >= MAX_OFFER_CUSTOMERS} onClick={() => toggle(customerIds, setCustomerIds, c.customerId)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-50">
                    <span className={cn("grid size-6 shrink-0 place-items-center rounded-md border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{on && <Check className="size-4" aria-hidden />}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-label font-bold">{c.name}</span>{c.sub && <span className="block truncate text-caption text-muted-foreground">{c.sub}</span>}</span>
                  </button>
                </li>
              );
            })}
            {members && matches.length === 0 && <li className="px-3 py-3 text-caption text-muted-foreground">No customers match.</li>}
          </ul>
          {matches.length > shown && <Button variant="outline" onClick={() => setShown(shown + PAGE)}>Show more ({matches.length - shown} left)</Button>}
          <p className="text-meta text-muted-foreground">{customerIds.length} of {MAX_OFFER_CUSTOMERS} selected. One offer can name up to {MAX_OFFER_CUSTOMERS} customers; use Societies or All for more.</p>
        </div>
      )}
      <p className="text-label font-bold text-primary" aria-live="polite">{reach == null ? "Counting customers…" : `Reaches ${reach} customer${reach === 1 ? "" : "s"}`}</p>
    </section>
  );

  const preview = (
    <section className={card} aria-label="What customers see">
      <p className="text-meta font-bold tracking-wide text-muted-foreground uppercase">What customers see</p>
      <OfferBanner vendorName={base.name} title={title.trim() || "Your title"} offerText={offerText.trim() || undefined} tail={`Till ${nice(validTill)}`} color={color} icon={icon} />
    </section>
  );

  const schedule = (
    <section className={card} aria-label="When to send">
      <h2 className="font-display text-section">When to send</h2>
      <SegmentedControl label="When" value={when} onChange={setWhen} options={[{ value: "now", label: "Send now" }, { value: "later", label: "Schedule" }]} />
      {when === "later" && (
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Date"><Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value || tomorrow)} /></FormField>
          <FormField label="Time"><Input type="time" value={time} onChange={(e) => setTime(e.target.value || "07:00")} /></FormField>
        </div>
      )}
      {when === "later" && <p className="text-meta text-muted-foreground">Customers see it from the chosen time. It is not sent as a notification: use Share on WhatsApp on the offer for an alert.</p>}
      {problem && title.trim() && <p className="text-caption text-danger">{problem}</p>}
      <Button size="lg" block disabled={!!problem || busy} onClick={send}>
        {when === "now" ? <Send aria-hidden /> : <Clock aria-hidden />} {when === "now" ? "Send offer" : "Schedule offer"}
      </Button>
    </section>
  );

  return (
    <>
      <header className="flex items-center gap-3">
        <button type="button" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/offers`)} className="grid size-11 place-items-center rounded-full hover:bg-surface2"><ArrowLeft className="size-6" /></button>
        <div>
          <h1 className="font-display text-heading leading-tight">New offer</h1>
          <p className="text-caption text-muted-foreground">{desktop ? "Send to your own customers only" : "Offers and announcements"}</p>
        </div>
      </header>
      {desktop ? (
        <div className="grid grid-cols-2 items-start gap-6">
          <div className="flex flex-col gap-4">{details}</div>
          <div className="flex flex-col gap-4">{who}{schedule}{preview}</div>
        </div>
      ) : (
        <>{details}{who}{schedule}{preview}</>
      )}
    </>
  );
}
