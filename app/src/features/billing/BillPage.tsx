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
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation(["billing", "common"]);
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
      <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={back}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">{t("bill.title")}</h1>
        <p className="truncate text-caption text-muted-foreground">{loaded ? `${loaded.customer.name} · ${periodLabel(month)}` : periodLabel(month)}</p>
      </div>
    </header>
  );

  if (data === "error") return <>{head}<EmptyState title={t("bill.loadError")} body={t("checkConnection")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (loaded === null) return <>{head}<p className="py-10 text-center text-muted-foreground">{t("bill.notFound")}</p></>;
  if (!loaded || !bill) return <>{head}<p className="text-muted-foreground" aria-busy>{t("bill.working")}</p></>;

  const c = loaded.customer;
  const address = customerAddress(base, c);
  const text = billText(base, c, bill);
  const prevLabel = bill.previous.length ? t("bill.prevDuesMonths", { months: bill.previous.map((r) => periodLabel(r.period, false).split(" ")[0]).join(", ") }) : t("bill.prevDues");
  const send = () => {
    window.open(whatsappUrl(text, c.phone ?? undefined), "_blank", "noopener");
    // A stored (closed) bill records when it was sent; an open month has no bill doc yet.
    if (loaded.stored) {
      markBillSent(base.bid, id, month).catch(() => toast.error(t("bill.markSentFailed")));
      setData({ key, v: { ...loaded, sentAt: new Date() } });
    }
  };

  const actions = (
    <>
      <Button size="lg" onClick={send}><Send aria-hidden /> {t("bill.send")}</Button>
      <Button size="lg" variant="outline" onClick={() => printBill(`${base.name} bill ${loaded.customer.name} ${month}`)}><Download aria-hidden /> {t("bill.pdf")}</Button>
      <Button size="lg" variant="outline" onClick={() => navigate(`/o/${base.bid}/customers/${id}/pay`)}><Receipt aria-hidden /> {t("bill.recordPayment")}</Button>
      <p className="text-caption text-muted-foreground">{t("bill.pdfHint")}</p>
      {loaded.sentAt && <StatusChip status="sent" className="self-start">{t("bill.sentOn", { date: format(loaded.sentAt, "d MMM") })}</StatusChip>}
    </>
  );

  const summary = (
    <section aria-label={t("bill.thisBill")} className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4">
      {desktop && <h2 className="font-display text-group">{t("bill.thisBill")}</h2>}
      <dl className="flex flex-col divide-y divide-border">
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{prevLabel}</dt><dd><AmountText paise={bill.previousTotal} /></dd></div>
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{t("bill.monthCharges", { month: periodLabel(month).split(" ")[0] })}</dt><dd><AmountText paise={bill.charges} /></dd></div>
        {bill.otherCharges > 0 && <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{t("bill.otherChargesMonth")}</dt><dd><AmountText paise={bill.otherCharges} /></dd></div>}
        {bill.creditApplied > 0 && <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{t("bill.paymentsApplied")}</dt><dd><AmountText paise={-bill.creditApplied} tone="credit" /></dd></div>}
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body font-bold">{t("bill.totalPayable")}</dt><dd><AmountText paise={bill.total} /></dd></div>
      </dl>
      {unclosedBefore && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{t("bill.unclosed", { month: periodLabel(prevMonth(month)) })}</p>}
      {loaded.stored && <p className="text-caption text-muted-foreground">{t("bill.closedNote", { month: periodLabel(month) })}</p>}
      {bill.unpriced > 0 && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{t("bill.unpriced", { count: bill.unpriced })} {loaded.stored ? t("bill.unpricedFixStored") : t("bill.unpricedFixOpen")}</p>}
      {!c.phone && <p className="text-caption text-muted-foreground">{t("bill.noPhone")}</p>}
      {desktop && actions}
    </section>
  );

  return (
    <>
      <PrintBill businessName={base.name} upiId={base.upiId} customerName={c.name} address={address} bill={bill} lang={base.lang} />
      {head}
      <SegmentedControl label={t("bill.billMonth")} options={options} value={month} onChange={(m) => setParams({ m }, { replace: true })} />
      {desktop ? (
        <div className="grid items-start gap-6 grid-cols-2">{summary}<WhatsAppPreview to={c.name} text={text} /></div>
      ) : (
        <>{summary}<WhatsAppPreview to={c.name} text={text} /><div className="flex flex-col gap-3">{actions}</div></>
      )}
    </>
  );
}
