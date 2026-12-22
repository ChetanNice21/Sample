import { amountToPay, duesEntries, formatPaise, pendingClaimsPaise, withDues } from "@doordelee/shared";
import { billLineText, periodLabel } from "@/i18n/format";
import { Check, IndianRupee } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { Button } from "@/components/ui/button";
import { ClaimSheet, MyClaimsList } from "./ClaimSheet";
import { CustomerPage } from "./CustomerPage";
import { useCustomer } from "./context";
import { latestBilledMonth, useMyBill, useMyClaims, useMyDues } from "./pay";

/**
 * Bills tab (BC_m, PA_m): what this vendor says is payable, Pay now and I have paid, then the bill month by month:
 * earlier unpaid dues (oldest first), the latest closed month's lines from its stored bill, and recent payments.
 * Cost: the customer doc (live) and one bill doc read; no ledger or delivery reads.
 */
export default function BillsPage() {
  const { uid, name, vendor: v, now } = useCustomer();
  const dues = useMyDues(v);
  const claims = useMyClaims(v.bid, uid);
  const [sheet, setSheet] = useState(false);
  const pending = pendingClaimsPaise(claims);
  const month = latestBilledMonth(dues.dues);
  const stored = useMyBill(v, month);
  const bill = useMemo(
    () => (month && stored.charges ? withDues(stored.charges, duesEntries(dues.dues), { billInLedger: stored.charges.charges }) : null),
    [month, stored.charges, dues.dues],
  );
  // Without a stored bill (nothing closed yet) the earlier-dues table still comes from the dues cache.
  const previous = useMemo(() => (bill ? bill.previous : month ? [] : withDues({ month: "9999-12", lines: [], skippedDays: [], unpriced: 0, charges: 0 }, duesEntries(dues.dues)).previous), [bill, month, dues.dues]);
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
        {bill && bill.previousTotal > 0 && <p className="text-caption text-muted-foreground">Previous unpaid {formatPaise(bill.previousTotal)} + {periodLabel(bill.month).split(" ")[0]} {formatPaise(bill.charges + bill.otherCharges - bill.creditApplied)}</p>}
        <p className="text-meta text-muted-foreground">Includes bills {v.name} has closed. This month's deliveries are added when they close the month.</p>
      </section>
      {previous.length > 0 && (
        <section aria-label="Previous unpaid dues" className="flex flex-col gap-1 rounded-[16px] border border-border bg-surface p-4">
          <h2 className="font-display text-group">Previous unpaid dues</h2>
          <p className="text-caption text-muted-foreground">Month by month, oldest first</p>
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {previous.map((r) => (
              <li key={r.period} className="flex items-start justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block text-row">{periodLabel(r.period)}</span>
                  <span className="block text-caption text-muted-foreground">{r.paid > 0 ? `${formatPaise(r.billed)} billed, ${formatPaise(r.paid)} paid` : "Nothing paid yet"}</span>
                </span>
                <AmountText paise={r.due} className="text-row" />
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 py-3 font-bold"><span>Previous dues total</span><AmountText paise={previous.reduce((n, r) => n + r.due, 0)} className="text-row" /></li>
          </ul>
        </section>
      )}
      {bill && (
        <section aria-label={`${periodLabel(bill.month)} charges`} className="flex flex-col gap-1 rounded-[16px] border border-border bg-surface p-4">
          <h2 className="font-display text-group">{periodLabel(bill.month)} charges</h2>
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {bill.lines.length === 0 && <li className="py-3 text-caption text-muted-foreground">No deliveries that month.</li>}
            {bill.lines.map((l) => {
              const [what, amount] = billLineText(l).split(" = ");
              return <li key={`${l.extra}|${l.name}|${l.packLabel}|${l.rate}`} className="flex items-start justify-between gap-3 py-3"><span className="text-row">{what}</span><span className="text-row">{amount}</span></li>;
            })}
            {bill.skippedDays.length > 0 && <li className="flex items-start justify-between gap-3 py-3"><span className="text-row">Skipped {bill.skippedDays.length} day{bill.skippedDays.length === 1 ? "" : "s"} ({bill.skippedDays.join(", ")})</span><span className="text-row text-muted-foreground">Not charged</span></li>}
            {bill.otherCharges > 0 && <li className="flex items-start justify-between gap-3 py-3"><span className="text-row">Other charges</span><AmountText paise={bill.otherCharges} className="text-row" /></li>}
            <li className="flex items-center justify-between gap-3 py-3 font-bold"><span>{periodLabel(bill.month).split(" ")[0]} total</span><AmountText paise={bill.charges} className="text-row" /></li>
          </ul>
          {bill.creditApplied > 0 && <p className="text-caption text-success">{formatPaise(bill.creditApplied)} paid in advance was taken off this month.</p>}
        </section>
      )}
      <MyClaimsList claims={claims} />
      {sheet && <ClaimSheet open={sheet} onOpenChange={setSheet} v={v} uid={uid} customerName={dues.name ?? name} suggestedPaise={pay} claims={claims} now={now} />}
    </CustomerPage>
  );
}
