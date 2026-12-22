import { amountToPay, duesEntries, formatPaise, pendingClaimsPaise, withDues } from "@doordelee/shared";
import { billLineText, periodLabel } from "@/i18n/format";
import { Check, IndianRupee } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("customer");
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
    <CustomerPage title={t("tabBills")}>
      <section className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4" aria-label={t("totalPayable", { name: v.name })}>
        <p className="text-meta font-bold tracking-wide text-muted-foreground uppercase">{t("totalPayable", { name: v.name })}</p>
        {dues.ready ? <AmountText paise={Math.max(dues.duePaise, 0)} className="font-display text-[40px] leading-none" /> : <div className="h-10 w-40 animate-pulse rounded-[8px] bg-surface2" aria-busy />}
        {dues.error && <p className="text-caption text-danger">{t("duesLoadError")}</p>}
        {pending > 0 && <p className="text-caption text-muted-foreground">{t("waitingSent", { amount: formatPaise(pending), name: v.name })}</p>}
        {dues.ready && dues.duePaise < 0 && <p className="text-caption text-success">{t("paidAdvance", { amount: formatPaise(-dues.duePaise) })}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" className="px-3" nativeButton={false} render={<Link to={`/c/pay?v=${v.bid}`} />}><IndianRupee aria-hidden /> {t("payNowBtn")}</Button>
          <Button size="lg" variant="secondary" className="bg-primary-soft px-3 text-primary hover:bg-primary-soft/80" onClick={() => setSheet(true)}><Check aria-hidden /> {t("iHavePaid")}</Button>
        </div>
        {bill && bill.previousTotal > 0 && <p className="text-caption text-muted-foreground">{t("previousPlusMonth", { prev: formatPaise(bill.previousTotal), month: periodLabel(bill.month).split(" ")[0], amount: formatPaise(bill.charges + bill.otherCharges - bill.creditApplied) })}</p>}
        <p className="text-meta text-muted-foreground">{t("billsIncludes", { name: v.name })}</p>
      </section>
      {previous.length > 0 && (
        <section aria-label={t("prevDues")} className="flex flex-col gap-1 rounded-[16px] border border-border bg-surface p-4">
          <h2 className="font-display text-group">{t("prevDues")}</h2>
          <p className="text-caption text-muted-foreground">{t("prevDuesSub")}</p>
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {previous.map((r) => (
              <li key={r.period} className="flex items-start justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block text-row">{periodLabel(r.period)}</span>
                  <span className="block text-caption text-muted-foreground">{r.paid > 0 ? t("billedPaid", { billed: formatPaise(r.billed), paid: formatPaise(r.paid) }) : t("nothingPaid")}</span>
                </span>
                <AmountText paise={r.due} className="text-row" />
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 py-3 font-bold"><span>{t("prevTotal")}</span><AmountText paise={previous.reduce((n, r) => n + r.due, 0)} className="text-row" /></li>
          </ul>
        </section>
      )}
      {bill && (
        <section aria-label={t("chargesHeading", { period: periodLabel(bill.month) })} className="flex flex-col gap-1 rounded-[16px] border border-border bg-surface p-4">
          <h2 className="font-display text-group">{t("chargesHeading", { period: periodLabel(bill.month) })}</h2>
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {bill.lines.length === 0 && <li className="py-3 text-caption text-muted-foreground">{t("noDeliveriesMonth")}</li>}
            {bill.lines.map((l) => {
              const [what, amount] = billLineText(l).split(" = ");
              return <li key={`${l.extra}|${l.name}|${l.packLabel}|${l.rate}`} className="flex items-start justify-between gap-3 py-3"><span className="text-row">{what}</span><span className="text-row">{amount}</span></li>;
            })}
            {bill.skippedDays.length > 0 && <li className="flex items-start justify-between gap-3 py-3"><span className="text-row">{t("skippedDaysLine", { count: bill.skippedDays.length, days: bill.skippedDays.join(", ") })}</span><span className="text-row text-muted-foreground">{t("notCharged")}</span></li>}
            {bill.otherCharges > 0 && <li className="flex items-start justify-between gap-3 py-3"><span className="text-row">{t("otherCharges")}</span><AmountText paise={bill.otherCharges} className="text-row" /></li>}
            <li className="flex items-center justify-between gap-3 py-3 font-bold"><span>{t("monthTotal", { month: periodLabel(bill.month).split(" ")[0] })}</span><AmountText paise={bill.charges} className="text-row" /></li>
          </ul>
          {bill.creditApplied > 0 && <p className="text-caption text-success">{t("creditApplied", { amount: formatPaise(bill.creditApplied) })}</p>}
        </section>
      )}
      <MyClaimsList claims={claims} />
      {sheet && <ClaimSheet open={sheet} onOpenChange={setSheet} v={v} uid={uid} customerName={dues.name ?? name} suggestedPaise={pay} claims={claims} now={now} />}
    </CustomerPage>
  );
}
