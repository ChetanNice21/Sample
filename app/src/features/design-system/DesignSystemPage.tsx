import { Check, CircleX, Filter, Moon, Sun, Undo2 } from "lucide-react";
import { useState } from "react";
import { AmountText } from "@/components/app/AmountText";
import { BottomSheet } from "@/components/app/BottomSheet";
import { BrandLockup } from "@/components/app/BrandLockup";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { DeliveryCard } from "@/components/app/DeliveryCard";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { QuantityStepper } from "@/components/app/QuantityStepper";
import { RadioList } from "@/components/app/RadioList";
import { SocietySection } from "@/components/app/SocietySection";
import { StatCard } from "@/components/app/StatCard";
import { StatusChip } from "@/components/app/StatusChip";
import { SyncIndicator } from "@/components/app/SyncIndicator";
import { undoToast } from "@/components/app/undoToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const SWATCHES = [
  ["Background", "bg"], ["Surface", "surface"], ["Surface 2", "surface2"], ["Border", "border"],
  ["Text", "text"], ["Muted text", "muted"], ["Primary", "primary"], ["Accent", "accent"],
  ["Success", "success"], ["Warning", "warn"], ["Danger", "danger"], ["Hero", "hero"],
] as const;

const REASONS = [
  { value: "locked", label: "Door locked" },
  { value: "said_no", label: "Customer said no" },
  { value: "stock", label: "Out of stock" },
  { value: "other", label: "Other" },
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="border-b border-border pb-2 font-display text-section">{title}</h2>
      {children}
    </section>
  );
}

function Panel({ dark }: { dark: boolean }) {
  const [qty, setQty] = useState(1.5);
  const [reason, setReason] = useState<(typeof REASONS)[number]["value"] | null>("locked");
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={cn(dark ? "dark" : "light", "min-w-0")}>
      <div className="flex flex-col gap-8 rounded-[20px] border border-border bg-background p-4 sm:p-6 text-foreground">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-heading">{dark ? "Dark" : "Light"}</h1>
          <BrandLockup size="sm" />
        </div>

        <Section title="Colour tokens">
          <div className="grid grid-cols-2 gap-3">
            {SWATCHES.map(([label, v]) => (
              <div key={v} className="flex items-center gap-3">
                <span className="size-9 shrink-0 rounded-[10px] border border-border" style={{ background: `var(--dd-${v})` }} />
                <span className="flex flex-col">
                  <span className="text-caption font-semibold">{label}</span>
                  <span className="text-meta text-muted-foreground">--{v}</span>
                </span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Type scale">
          <p className="font-display text-display">Display 36 · Baloo 2</p>
          <p className="font-display text-heading">Heading 26 · आज की डिलीवरी</p>
          <p className="font-display text-section">Section 20 · Green Valley</p>
          <p>Body 16 · Noto Sans — Milk delivered to A-302 at 6:12 AM.</p>
          <p className="text-caption text-muted-foreground">Caption 14 · muted, never below 4.5:1</p>
          <p data-num className="text-amount-hero font-bold tabular-nums">₹1,25,000 · 1.5 L · 24 / 52</p>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap gap-3">
            <Button><Check />Delivered</Button>
            <Button variant="secondary">Skip</Button>
            <Button variant="outline"><Filter />Filters</Button>
            <Button variant="ghost"><Undo2 />Undo</Button>
            <Button variant="destructive"><CircleX />Delete</Button>
            <Button disabled>Disabled</Button>
          </div>
        </Section>

        <Section title="Inputs">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Customer name"><Input defaultValue="Mr. Joshi" /></FormField>
            <FormField label="Flat"><Input defaultValue="B-10" /></FormField>
            <FormField label="Phone (error)" error="Enter a 10-digit mobile number" className="col-span-2">
              <Input defaultValue="98765" inputMode="tel" />
            </FormField>
          </div>
        </Section>

        <Section title="Status chips and amounts">
          <div className="flex flex-wrap gap-2">
            <StatusChip status="delivered" />
            <StatusChip status="pending" />
            <StatusChip status="changed" />
            <StatusChip status="notDelivered" />
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <AmountText paise={12_500_000} size="hero" />
            <AmountText paise={234_000} size="delta" tone="due" />
            <AmountText paise={120_000} size="delta" tone="credit" sign />
            <QuantityStepper value={qty} onChange={setQty} unit="L" />
          </div>
        </Section>

        <Section title="Delivery card, all states">
          <SocietySection name="Green Valley" done={8} total={18}>
            <DeliveryCard name="Mr. Patil" meta="Green Valley · A-302" qty={1} unit="L" status="pending" onTap={() => undoToast("Mr. Patil marked delivered", () => {})} onNotDelivered={() => setSheet(true)} onLongPress={() => setSheet(true)} />
            <DeliveryCard name="Mr. Joshi" meta="Pressed · Green Valley · B-101" qty={1.5} unit="L" status="pending" className="[&>button]:bg-surface2" />
            <DeliveryCard name="Mrs. Iyer" meta="Swipe left to reveal" qty={2} unit="L" status="pending" revealed onNotDelivered={() => setSheet(true)} />
            <DeliveryCard name="Dr. Kulkarni" meta="Green Valley · B-204" qty={1} unit="L" status="changed" chip={<StatusChip tone="warn">Qty 1 L → 0.5 L</StatusChip>} />
            <DeliveryCard name="Mr. Khan" meta="Door locked · 6:41 AM" qty={1} unit="L" status="notDelivered" />
            <DeliveryCard name="Mrs. Deshmukh" meta="6:12 AM · Ramesh" qty={1} unit="L" status="delivered" />
          </SocietySection>
        </Section>

        <Section title="Bottom sheet, dialogs, stats">
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setSheet(true)}>Open sheet</Button>
            <Button variant="outline" onClick={() => setConfirm(true)}>Open confirm</Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Today's milk" value="86 L" foot="12 customers left" />
            <StatCard label="Dues" value={<AmountText paise={4_520_000} tone="due" />} foot="9 customers" />
          </div>
        </Section>

        <Section title="Toast, sync, offline, empty">
          <div className="flex min-h-13 items-center gap-3 rounded-[14px] bg-foreground py-1.5 pr-1.5 pl-4 text-label font-semibold text-background shadow-toast">
            <Check className="size-5" strokeWidth={3} /> <span className="flex-1">Mr. Nair marked delivered</span>
            <button className="inline-flex h-11 items-center gap-1 px-3 font-bold underline"><Undo2 className="size-4" />Undo</button>
          </div>
          <div className="flex flex-wrap gap-4">
            <SyncIndicator state={{ kind: "synced" }} />
            <SyncIndicator state={{ kind: "syncing" }} />
            <SyncIndicator state={{ kind: "offline", pending: 3 }} />
          </div>
          <EmptyState title="All delivered for today" body="Nothing pending on this route." action={<Button variant="outline">See today’s summary</Button>} />
        </Section>
      </div>

      <BottomSheet
        open={sheet}
        onOpenChange={setSheet}
        title="Why not delivered?"
        description="Mr. Khan · Green Valley C-14"
        footer={<Button block onClick={() => setSheet(false)}><CircleX />Mark not delivered</Button>}
      >
        <RadioList name={`reason-${dark}`} options={REASONS} value={reason} onChange={setReason} />
      </BottomSheet>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Mark all in Green Valley?"
        body="10 pending deliveries will be marked delivered."
        confirmLabel="Mark all delivered"
        onConfirm={() => undoToast("10 marked delivered")}
      />
    </div>
  );
}

export default function DesignSystemPage() {
  const { theme, toggle } = useTheme();
  return (
    <main className="mx-auto flex max-w-[1440px] flex-col gap-6 p-4 lg:p-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-heading">DoorDelee design system</h1>
          <p className="text-caption text-muted-foreground">Tokens, type and the components/app wrappers. Placeholder brand: swap logo and theme only.</p>
        </div>
        <Button variant="outline" size="icon" onClick={toggle} aria-label="Toggle dark mode">
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel dark={false} />
        <Panel dark />
      </div>
    </main>
  );
}
