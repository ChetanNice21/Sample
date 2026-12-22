import { amountToPay, isAndroid, monthKey, parseRupees, pendingClaimsPaise, today, formatPaise } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { EmptyState } from "@/components/app/EmptyState";
import { IHavePaid, UpiPayPanel } from "@/components/app/QRPayCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { ClaimSheet, MyClaimsList } from "./ClaimSheet";
import { useCustomer } from "./context";
import { useMyClaims, useMyDues } from "./pay";

/**
 * Pay one vendor (C7 iPhone, PQ_d computer, PA_m Android): dues from the customer's own record, minus claims still
 * waiting, paid in the customer's own UPI app. "I have paid" sends a claim; the vendor confirms it into the ledger.
 */
export default function PayPage() {
  const { uid, name, vendor: v, now } = useCustomer();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const dues = useMyDues(v);
  const claims = useMyClaims(v.bid, uid);
  const [custom, setCustom] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const android = typeof navigator !== "undefined" && isAndroid(navigator.userAgent);

  const pending = pendingClaimsPaise(claims);
  const due = amountToPay(dues.duePaise, pending);
  const customPaise = custom == null ? null : parseRupees(custom);
  const pay = customPaise ?? due;
  const upiId = v.profile?.upiId ?? null;

  const head = (
    <header className="flex items-center gap-3">
      {!desktop && <Button size="icon-sm" variant="ghost" aria-label="Back" onClick={() => navigate(`/c/bills?v=${v.bid}`)}><ArrowLeft /></Button>}
      <div className="min-w-0">
        <h1 className="font-display text-heading">Pay {v.name}</h1>
        <p className="text-caption text-muted-foreground">{android ? "Pay in your UPI app, then tell us you have paid" : "Scan or copy, then tell us you have paid"}</p>
      </div>
    </header>
  );
  if (dues.error) return <>{head}<EmptyState title="Could not load what you owe" body="Check your connection and try again." action={<Button onClick={() => location.reload()}>Try again</Button>} /></>;
  if (!dues.ready) return <>{head}<p className="text-muted-foreground" aria-busy>Loading…</p></>;

  const amountSlot = (
    <div className="flex flex-col items-center gap-2">
      {custom == null ? (
        <AmountText paise={pay} className="font-display text-[44px] leading-none" />
      ) : (
        <Input aria-label="Amount to pay" inputMode="decimal" autoFocus className="h-14 max-w-[200px] text-center text-h2 font-bold" value={custom} onChange={(e) => setCustom(e.target.value)} />
      )}
      {pending > 0 && <p className="text-meta text-muted-foreground">{formatPaise(pending)} you sent earlier is waiting for {v.name} to confirm.</p>}
      {dues.duePaise < 0 && <p className="text-meta text-success">You have {formatPaise(-dues.duePaise)} paid in advance.</p>}
      {custom == null ? (
        <button type="button" className="flex items-center gap-1 text-meta font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setCustom(pay > 0 ? String(pay / 100) : "")}>
          <Pencil className="size-3.5" aria-hidden /> Pay a different amount
        </button>
      ) : (
        <button type="button" className="text-meta font-semibold text-primary" onClick={() => setCustom(null)}>Pay the full {formatPaise(due)}</button>
      )}
    </div>
  );

  return (
    <>
      {head}
      <UpiPayPanel
        name={v.name}
        upiId={upiId}
        amountPaise={pay}
        note={`${periodLabel(monthKey(today(undefined, now)), false)} bill`}
        android={android}
        desktop={desktop}
        amountSlot={amountSlot}
        paid={<IHavePaid name={v.name} secondary={android} onClick={() => setSheet(true)} />}
      />
      <MyClaimsList claims={claims} />
      {sheet && (
        <ClaimSheet open={sheet} onOpenChange={setSheet} v={v} uid={uid} customerName={dues.name ?? name} suggestedPaise={pay} claims={claims} now={now} />
      )}
    </>
  );
}
