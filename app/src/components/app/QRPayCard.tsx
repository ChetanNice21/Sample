import { upiPayUrl, type Paise } from "@doordelee/shared";
import { Check, Copy, IndianRupee, Info } from "lucide-react";
import QRCode from "qrcode";
import { useMemo, type ReactNode } from "react";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const card = "rounded-[16px] border border-border bg-surface p-4";

/** A QR code drawn as one SVG path in the qr-ink / qr-paper tokens (dark on light in both themes, so it scans). */
export function UpiQr({ value, label, className }: { value: string; label: string; className?: string }) {
  const { size, d } = useMemo(() => {
    const m = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
    let path = "";
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) path += `M${c + 2} ${r + 2}h1v1h-1z`;
    return { size: m.size + 4, d: path };
  }, [value]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={cn("aspect-square bg-qr-paper", className)}>
      <path d={d} className="fill-qr-ink" />
    </svg>
  );
}

async function copyUpiId(upiId: string) {
  try {
    await navigator.clipboard.writeText(upiId);
    toast.success("UPI ID copied");
  } catch {
    toast.error(`Could not copy. The UPI ID is ${upiId}`);
  }
}

/**
 * C7 (iPhone), PQ_d (computer) and the Android variant of PA_m: what to pay, how to pay it in the customer's own UPI
 * app, and the "I have paid" action. No gateway: Android gets the upi:// deep link (the phone shows its UPI app list),
 * everything else gets a QR of the same link plus Copy UPI ID.
 */
export function UpiPayPanel({
  name,
  upiId,
  amountPaise,
  note,
  android,
  desktop,
  amountSlot,
  paid,
}: {
  name: string;
  upiId: string | null;
  amountPaise: Paise;
  /** Shown in the UPI app as the payment note. */
  note?: string;
  android: boolean;
  desktop: boolean;
  /** Replaces the plain amount (for example with a "Change amount" control). */
  amountSlot?: ReactNode;
  /** The "I have paid" button and its footnote. */
  paid?: ReactNode;
}) {
  const link = upiId ? upiPayUrl({ upiId, name, amountPaise, note }) : null;
  const amount = (
    <section className={cn(card, "flex flex-col items-center gap-1 text-center")} aria-label="Amount to pay">
      <p className="text-caption text-muted-foreground">Amount to pay {name}</p>
      {amountSlot ?? <AmountText paise={amountPaise} className="font-display text-[44px] leading-none" />}
    </section>
  );
  if (!upiId || !link) {
    return (
      <>
        {amount}
        <section className={card}>
          <p className="text-body">{name} has not added a UPI ID yet. Pay them in cash or ask for their UPI ID.</p>
        </section>
        {paid}
      </>
    );
  }
  const payTo = (
    <section className={cn(card, "flex flex-col gap-3")} aria-label="Pay to">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-meta text-muted-foreground">Pay to</p>
          <p className="truncate text-row font-bold" data-num>{upiId}</p>
        </div>
        <Button variant="outline" onClick={() => void copyUpiId(upiId)}><Copy aria-hidden /> Copy UPI ID</Button>
      </div>
      {!android && (
        <p className="flex gap-2 rounded-[12px] bg-success-bg px-3 py-3 text-label font-semibold text-success">
          <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
          UPI links do not open apps reliably on iPhone or a computer. Copy the UPI ID or scan the QR, pay in your UPI app, then come back.
        </p>
      )}
    </section>
  );
  if (android) {
    return (
      <>
        {amount}
        <a href={link} className="flex h-14 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-row font-bold text-primary-foreground">
          <IndianRupee className="size-5" aria-hidden /> Pay with a UPI app
        </a>
        <p className="-mt-2 text-center text-meta text-muted-foreground">Your phone shows its own UPI apps, with the amount and note filled in.</p>
        {payTo}
        {paid}
      </>
    );
  }
  const qr = (
    <section className={cn(card, "flex flex-col items-center gap-3")} aria-label="UPI QR code">
      <UpiQr value={link} label={`UPI QR code to pay ${name}`} className={cn("rounded-[8px]", desktop ? "w-[240px]" : "w-[200px]")} />
      <p className="text-label text-muted-foreground">Scan with any UPI app on {desktop ? "your" : "another"} phone</p>
    </section>
  );
  if (desktop) {
    return (
      <>
        {amount}
        <div className="grid grid-cols-2 items-start gap-5">
          {qr}
          <div className="flex flex-col gap-5">{payTo}{paid}</div>
        </div>
      </>
    );
  }
  return <>{amount}{qr}{payTo}{paid}</>;
}

/** The "I have paid" button with the note under it (C7, PQ_d). */
export function IHavePaid({ name, onClick, secondary }: { name: string; onClick: () => void; /** Android: "Pay with a UPI app" is the main button. */ secondary?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" block variant={secondary ? "secondary" : "default"} onClick={onClick}><Check aria-hidden /> I have paid</Button>
      <p className="text-center text-caption text-muted-foreground">Your dues change after {name} confirms your payment.</p>
    </div>
  );
}
