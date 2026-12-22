import { duesEntries, monthKey, today as todayKey, withDues } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { format } from "@/i18n/date";
import { ArrowLeft, Download, Receipt, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { EmptyState } from "@/components/app/EmptyState";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { WhatsAppPreview } from "@/components/app/WhatsAppPreview";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { whatsappUrl } from "@/features/setup/share";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { toast } from "sonner";
import { StatusChip } from "@/components/app/StatusChip";
import { loadBillInputs, markBillSent, prevMonth, type BillInputs } from "./data";
import { billText, customerAddress } from "./message";
import { PrintBill } from "./PrintBill";
import { printBill } from "./print";

/**
 * One customer's bill for a month (Bill, BW_d): this month's charges priced day by day, earlier dues from the ledger
 * (payments applied oldest first), the WhatsApp text for this vendor only, and a wa.me link to send it.
 */
export default function BillPage() {
  const { id = "" } = useParams();
  const { base } = useOwner();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayKey(base.tz);
  const thisMonth = monthKey(today);
  const month = /^\d{4}-\d{2}$/.test(params.get("m") ?? "") && params.get("m")! <= thisMonth ? params.get("m")! : thisMonth;
  const [data, setData] = useState<{ key: string; v: BillInputs | null } | "error" | undefined>(undefined);
  const closed = !!base.closedThrough && month <= base.closedThrough;
  const key = `${id}|${month}|${closed}`;

  useEffect(() => {
    let live = true;
    loadBillInputs(base.bid, id, month, today, closed)
      .then((v) => live && setData({ key, v }))
      .catch(() => live && setData("error"));
    return () => {
      live = false;
    };
  }, [base.bid, id, month, today, closed, key]);

  const loaded = data && data !== "error" && data.key === key ? data.v : undefined;
  // Previous dues and credit come from the customer's dues cache (kept in step with the ledger), not a ledger read.
  const bill = useMemo(() => (loaded ? withDues(loaded.charges, duesEntries(loaded.customer.dues), { billInLedger: loaded.stored ? loaded.charges.charges : 0 }) : null), [loaded]);
  // Earlier months not closed yet: their charges are not in the ledger, so they are missing from previous dues.
  const unclosedBefore = prevMonth(month) >= base.firstMonth && (!base.closedThrough || base.closedThrough < prevMonth(month));

  const back = () => navigate(`/o/${base.bid}/customers/${id}`);
  const options = [
    { value: prevMonth(thisMonth), label: periodLabel(prevMonth(thisMonth)) },
    { value: thisMonth, label: periodLabel(thisMonth) },
  ];

  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={back}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">WhatsApp bill</h1>
        <p className="truncate text-caption text-muted-foreground">{loaded ? `${loaded.customer.name} · ${periodLabel(month)}` : periodLabel(month)}</p>
      </div>
    </header>
  );

  if (data === "error") return <>{head}<EmptyState title="Could not load the bill" body="Check your connection and try again." action={<Button onClick={() => location.reload()}>Try again</Button>} /></>;
  if (loaded === null) return <>{head}<p className="py-10 text-center text-muted-foreground">This customer was not found.</p></>;
  if (!loaded || !bill) return <>{head}<p className="text-muted-foreground" aria-busy>Working out the bill…</p></>;

  const c = loaded.customer;
  const address = customerAddress(base, c);
  const text = billText(base, c, bill);
  const prevLabel = bill.previous.length ? `Previous dues (${bill.previous.map((r) => periodLabel(r.period, false).split(" ")[0]).join(", ")})` : "Previous dues";
  const send = () => {
    window.open(whatsappUrl(text, c.phone ?? undefined), "_blank", "noopener");
    // A stored (closed) bill records when it was sent; an open month has no bill doc yet.
    if (loaded.stored) {
      markBillSent(base.bid, id, month).catch(() => toast.error("Could not mark the bill as sent."));
      setData({ key, v: { ...loaded, sentAt: new Date() } });
    }
  };

  const summary = (
    <section aria-label="This bill" className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4">
      {desktop && <h2 className="font-display text-group">This bill</h2>}
      <dl className="flex flex-col divide-y divide-border">
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{prevLabel}</dt><dd><AmountText paise={bill.previousTotal} /></dd></div>
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{periodLabel(month).split(" ")[0]} charges</dt><dd><AmountText paise={bill.charges} /></dd></div>
        {bill.otherCharges > 0 && <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">Other charges this month</dt><dd><AmountText paise={bill.otherCharges} /></dd></div>}
        {bill.creditApplied > 0 && <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">Payments applied</dt><dd><AmountText paise={-bill.creditApplied} tone="credit" /></dd></div>}
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body font-bold">Total payable</dt><dd><AmountText paise={bill.total} /></dd></div>
      </dl>
      {unclosedBefore && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{periodLabel(prevMonth(month))} is not closed yet, so its charges are not in previous dues. Close it on the Billing tab.</p>}
      {loaded.stored && <p className="text-caption text-muted-foreground">{periodLabel(month)} is closed: these charges are the stored bill.</p>}
      {bill.unpriced > 0 && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{bill.unpriced} delivered item{bill.unpriced === 1 ? " has" : "s have"} no rate on {bill.unpriced === 1 ? "its" : "their"} day, so {bill.unpriced === 1 ? "it is" : "they are"} left out of this bill. {loaded.stored ? "Add the missing amount as an extra charge on the customer." : "Set the rate and open the bill again."}</p>}
      {!c.phone && <p className="text-caption text-muted-foreground">No phone number saved: WhatsApp will ask who to send it to.</p>}
      <Button size="lg" onClick={send}><Send aria-hidden /> Send on WhatsApp</Button>
      <Button size="lg" variant="outline" onClick={() => printBill(`${base.name} bill ${loaded.customer.name} ${month}`)}><Download aria-hidden /> Download PDF with UPI QR</Button>
      <Button size="lg" variant="outline" onClick={() => navigate(`/o/${base.bid}/customers/${id}/pay`)}><Receipt aria-hidden /> Record a payment</Button>
      <p className="text-caption text-muted-foreground">PDF: choose "Save as PDF" in the print window.</p>
      {loaded.sentAt && <StatusChip status="sent" className="self-start">Bill sent {format(loaded.sentAt, "d MMM")}</StatusChip>}
    </section>
  );

  return (
    <>
      <PrintBill businessName={base.name} upiId={base.upiId} customerName={c.name} address={address} bill={bill} issued={format(new Date(), "d MMM yyyy")} />
      {head}
      <SegmentedControl label="Bill month" options={options} value={month} onChange={(m) => setParams({ m }, { replace: true })} />
      {desktop ? (
        <div className="grid items-start gap-6 grid-cols-2">{summary}<WhatsAppPreview to={c.name} text={text} /></div>
      ) : (
        <>{summary}<WhatsAppPreview to={c.name} text={text} /></>
      )}
    </>
  );
}
