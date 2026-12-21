import { billMessage, buildBill, monthKey, periodLabel, today as todayKey } from "@doordelee/shared";
import { ArrowLeft, Download, Receipt, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { EmptyState } from "@/components/app/EmptyState";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { WhatsAppPreview } from "@/components/app/WhatsAppPreview";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { useOwner } from "@/features/owner/owner-context";
import { whatsappUrl } from "@/features/setup/share";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { loadBillInputs, prevMonth, type BillInputs } from "./data";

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
  const key = `${id}|${month}`;

  useEffect(() => {
    let live = true;
    loadBillInputs(base.bid, id, month, today)
      .then((v) => live && setData({ key, v }))
      .catch(() => live && setData("error"));
    return () => {
      live = false;
    };
  }, [base.bid, id, month, today, key]);

  const loaded = data && data !== "error" && data.key === key ? data.v : undefined;
  const bill = useMemo(() => (loaded ? buildBill({ month, deliveries: loaded.deliveries, rates: loaded.rates, ledger: loaded.ledger }) : null), [loaded, month]);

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
  const area = base.areas.find((a) => a.id === c.areaId);
  const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
  const address = [area?.name, wing && `Wing ${wing}`, c.flat ? c.flat : c.houseNo ? `House ${c.houseNo}` : ""].filter(Boolean).join(", ");
  const text = billMessage({ businessName: base.name, appName: brand.name, customerName: c.name, address, bill, upiId: base.upiId || undefined });
  const prevLabel = bill.previous.length ? `Previous dues (${bill.previous.map((r) => periodLabel(r.period, false).split(" ")[0]).join(", ")})` : "Previous dues";
  const send = () => window.open(whatsappUrl(text, c.phone ?? undefined), "_blank", "noopener");

  const summary = (
    <section aria-label="This bill" className="flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4">
      {desktop && <h2 className="font-display text-group">This bill</h2>}
      <dl className="flex flex-col divide-y divide-border">
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{prevLabel}</dt><dd><AmountText paise={bill.previousTotal} /></dd></div>
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">{periodLabel(month).split(" ")[0]} charges</dt><dd><AmountText paise={bill.charges} /></dd></div>
        {bill.creditApplied > 0 && <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body">Payments applied</dt><dd><AmountText paise={-bill.creditApplied} tone="credit" /></dd></div>}
        <div className="flex items-center justify-between gap-3 py-3"><dt className="text-body font-bold">Total payable</dt><dd><AmountText paise={bill.total} /></dd></div>
      </dl>
      {bill.unpriced > 0 && <p className="rounded-[12px] bg-warn-bg px-3 py-2 text-caption text-warn">{bill.unpriced} delivered item{bill.unpriced === 1 ? " has" : "s have"} no rate on {bill.unpriced === 1 ? "its" : "their"} day, so {bill.unpriced === 1 ? "it is" : "they are"} left out of this bill. Set the rate and open the bill again.</p>}
      {!c.phone && <p className="text-caption text-muted-foreground">No phone number saved: WhatsApp will ask who to send it to.</p>}
      <Button size="lg" onClick={send}><Send aria-hidden /> Send on WhatsApp</Button>
      <Button size="lg" variant="outline" disabled><Download aria-hidden /> Download PDF with UPI QR</Button>
      <Button size="lg" variant="outline" disabled><Receipt aria-hidden /> Record a payment</Button>
      <p className="text-caption text-muted-foreground">PDF and payments arrive with billing (next phase).</p>
    </section>
  );

  return (
    <>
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
