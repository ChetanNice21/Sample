import { amountToPay, formatPaise, pendingClaimsPaise } from "@doordelee/shared";
import { Check, IndianRupee } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { Button } from "@/components/ui/button";
import { ClaimSheet, MyClaimsList } from "./ClaimSheet";
import { CustomerPage } from "./CustomerPage";
import { useCustomer } from "./context";
import { useMyClaims, useMyDues } from "./pay";

/**
 * Bills tab, first part (the top card of BC_m / PA_m): what this vendor says is payable, Pay now and I have paid, and
 * the customer's recent payments. The month-by-month bill (rest of BC_m) is LATER item 27.
 */
export default function BillsPage() {
  const { uid, name, vendor: v, now } = useCustomer();
  const dues = useMyDues(v);
  const claims = useMyClaims(v.bid, uid);
  const [sheet, setSheet] = useState(false);
  const pending = pendingClaimsPaise(claims);
  const pay = amountToPay(dues.duePaise, pending);
  return (
    <CustomerPage title="Bills">
      <section className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4" aria-label={`Total payable to ${v.name}`}>
        <p className="text-meta font-bold tracking-wide text-muted-foreground uppercase">Total payable to {v.name}</p>
        {dues.ready ? <AmountText paise={Math.max(dues.duePaise, 0)} className="font-display text-[40px] leading-none" /> : <div className="h-10 w-40 animate-pulse rounded-[8px] bg-surface2" aria-busy />}
        {dues.error && <p className="text-caption text-danger">Could not load your dues. Check your connection.</p>}
        {pending > 0 && <p className="text-caption text-muted-foreground">{formatPaise(pending)} you sent is waiting for {v.name} to confirm.</p>}
        {dues.ready && dues.duePaise < 0 && <p className="text-caption text-success">{formatPaise(-dues.duePaise)} paid in advance.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" nativeButton={false} render={<Link to={`/c/pay?v=${v.bid}`} />}><IndianRupee aria-hidden /> Pay now</Button>
          <Button size="lg" variant="secondary" onClick={() => setSheet(true)}><Check aria-hidden /> I have paid</Button>
        </div>
        <p className="text-meta text-muted-foreground">Includes bills {v.name} has closed. This month's deliveries are added when they close the month.</p>
      </section>
      <MyClaimsList claims={claims} />
      {sheet && <ClaimSheet open={sheet} onOpenChange={setSheet} v={v} uid={uid} customerName={dues.name ?? name} suggestedPaise={pay} claims={claims} now={now} />}
    </CustomerPage>
  );
}
