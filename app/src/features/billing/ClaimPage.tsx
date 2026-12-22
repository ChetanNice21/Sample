import { allocateDues, duesEntries, formatPaise, parseRupees, paymentPreview, MAX_CLAIM_PAISE, type Customer, type PaymentClaim } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Check, Pencil, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { BottomSheet } from "@/components/app/BottomSheet";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { db } from "@/lib/firebase";
import { claimTime, type ClaimRow } from "./claims";
import { confirmClaim, rejectClaim } from "./ledger";

type Loaded = { claim: ClaimRow; customer: (Customer & { id: string }) | null };
const card = "flex flex-col gap-4 rounded-[16px] border border-border bg-surface p-4";
const monthName = (p: string) => periodLabel(p);

/**
 * Owner confirm payment (OC_m, OC_d): a customer's "I have paid" claim, checked against the UTR, with the
 * oldest-first effect on their dues. Confirm writes the ledger payment and the dues change in one batch; "Not
 * received" closes the claim with no money moved; "Change amount" confirms what actually arrived.
 */
export default function ClaimPage() {
  const { t } = useTranslation(["billing", "common"]);
  const { claimId = "" } = useParams();
  const { base } = useOwner();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [data, setData] = useState<Loaded | null | "error" | undefined>(undefined);

  useEffect(() => {
    let live = true;
    (async () => {
      const s = await getDoc(doc(db, "businesses", base.bid, "paymentClaims", claimId));
      if (!s.exists()) return null;
      const claim = { ...(s.data() as PaymentClaim), id: s.id };
      const c = await getDoc(doc(db, "businesses", base.bid, "customers", claim.customerId));
      return { claim, customer: c.exists() && c.get("status") !== "removed" ? { id: c.id, ...(c.data() as Customer) } : null };
    })()
      .then((v) => live && setData(v))
      .catch(() => live && setData("error"));
    return () => {
      live = false;
    };
  }, [base.bid, claimId]);

  const back = () => navigate(`/o/${base.bid}/billing`);
  const head = (
    <header className="flex items-center gap-3">
      {!desktop && <Button size="icon-sm" variant="ghost" aria-label={t("common:back")} onClick={back}><ArrowLeft /></Button>}
      <div className="min-w-0">
        <h1 className="font-display text-heading">{data && data !== "error" && data.claim.status !== "claimed" ? t("claim.title") : t("claim.titleClaimed")}</h1>
        <p className="truncate text-caption text-muted-foreground">{desktop ? t("claim.sub") : base.name}</p>
      </div>
    </header>
  );
  if (data === "error") return <>{head}<EmptyState title={t("claim.loadError")} body={t("checkConnection")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (data === null) return <>{head}<p className="py-10 text-center text-muted-foreground">{t("claim.notFound")}</p></>;
  if (!data) return <>{head}<p className="text-muted-foreground" aria-busy>{t("loading")}</p></>;
  return <>{head}<ClaimView data={data} onDone={back} /></>;
}

/** The OC_m / OC_d body for a loaded claim (split out so it can be previewed without Firestore). */
export function ClaimView({ data, onDone }: { data: Loaded; onDone: () => void }) {
  const { t } = useTranslation("billing");
  const { base } = useOwner();
  const desktop = useIsDesktop();
  const [amount, setAmount] = useState<string | null>(null);
  const [amountError, setAmountError] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const back = onDone;
  const { claim, customer } = data;
  const open = claim.status === "claimed";
  const area = customer ? base.areas.find((a) => a.id === customer.areaId) : undefined;
  const wing = area?.wings.find((w) => w.id === customer?.wingId)?.name;
  const spot = customer ? [area?.name, wing && t("claim.wing", { name: wing }), customer.flat ?? (customer.houseNo ? t("send.house", { no: customer.houseNo }) : "")].filter(Boolean).join(", ") : "";
  const paise = amount == null ? claim.amountPaise : parseRupees(amount);
  const shown = paise ?? 0;
  const unpaid = customer ? allocateDues(duesEntries(customer.dues), "9999-99").rows : [];
  const preview = customer && shown > 0 ? paymentPreview(customer.dues, shown) : { rows: [], advance: 0 };
  const after = (customer?.duePaise ?? 0) - shown;

  const confirm = () => {
    if (!customer) return;
    if (paise == null || paise > MAX_CLAIM_PAISE) return setAmountError(t("claim.amountError"));
    confirmClaim(base.bid, customer, claim, paise);
    toast.success(t("claim.confirmedToast", { amount: formatPaise(paise), name: customer.name }));
    back();
  };
  const reject = () => {
    rejectClaim(base.bid, claim.id, reason);
    toast.success(t("claim.rejectedToast", { name: customer?.name ?? t("claim.theCustomer") }));
    back();
  };

  const row = (label: string, value: string) => (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
      <dt className="text-body">{label}</dt>
      <dd className="text-body" data-num>{value}</dd>
    </div>
  );
  const claimCard = (
    <section className={card} aria-label={t("claim.aria")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-section break-words">{customer?.name ?? claim.customerName}</p>
          {spot && <p className="text-caption text-muted-foreground">{spot}</p>}
        </div>
        <StatusChip status={claim.status === "claimed" ? "claimed" : claim.status === "confirmed" ? "confirmed" : "rejected"} />
      </div>
      <AmountText paise={claim.amountPaise} size="amount" />
      <dl className="flex flex-col gap-3">
        {row("UTR", claim.utr ?? t("claim.notGiven"))}
        {row(t("claim.claimedOn"), format(claimTime(claim), "d MMM, h:mm a"))}
        {row(t("claim.paidOn"), format(parseISO(claim.paidOn), "d MMM yyyy"))}
        {claim.note && row(t("claim.note"), claim.note)}
        {claim.status === "confirmed" && claim.confirmedPaise != null && row(t("claim.confirmed"), formatPaise(claim.confirmedPaise))}
        {claim.status === "rejected" && claim.rejectReason && row(t("claim.reason"), claim.rejectReason)}
      </dl>
      {open && (
        <p className="flex gap-2 rounded-[12px] bg-warn-bg px-3 py-3 text-label font-semibold text-warn">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          {claim.utr ? t("claim.matchUtr") : t("claim.noUtrHint")}
        </p>
      )}
    </section>
  );

  const effect = open && customer && (
    <section className={card} aria-label={t("claim.effect")}>
      <h2 className="font-display text-group">{t("claim.oldestFirst")}</h2>
      {amount != null && (
        <FormField label={t("claim.amountReceived")} error={amountError}>
          <Input inputMode="decimal" autoFocus value={amount} onChange={(e) => { setAmount(e.target.value); setAmountError(""); }} />
        </FormField>
      )}
      <ul className="flex flex-col">
        {unpaid.map((r) => {
          const p = preview.rows.find((x) => x.period === r.period);
          return (
            <li key={r.period} className="flex items-start justify-between gap-3 border-b border-border py-3 first:pt-0">
              <span className={p?.cleared ? "text-body text-success" : "text-body"}>{monthName(r.period)} · {formatPaise(r.due)}</span>
              <span className={p?.cleared ? "text-body text-success" : "text-right text-body"}>
                {!p ? t("claim.unchanged") : p.cleared ? t("claim.cleared") : t("claim.paidLeft", { paid: formatPaise(p.applied), left: formatPaise(r.due - p.applied) })}
              </span>
            </li>
          );
        })}
        {preview.advance > 0 && <li className="flex justify-between gap-3 border-b border-border py-3"><span className="text-body">{t("claim.advanceLater")}</span><span className="text-body text-success">{formatPaise(preview.advance)}</span></li>}
        <li className="flex justify-between gap-3 pt-3">
          <span className="text-body font-bold">{after < 0 ? t("claim.advanceAfter") : t("claim.duesAfter")}</span>
          <AmountText paise={Math.abs(after)} />
        </li>
      </ul>
      <p className="text-meta text-muted-foreground">{t("claim.monthNote")}</p>
      <Button size="lg" block onClick={confirm}><Check aria-hidden /> {amount != null && paise ? t("claim.confirmAmount", { amount: formatPaise(paise) }) : t("claim.confirmPayment")}</Button>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" className="text-danger" onClick={() => setRejecting(true)}>{t("claim.notReceived")}</Button>
        <Button variant="outline" onClick={() => setAmount(amount == null ? String(claim.amountPaise / 100) : null)}>
          <Pencil aria-hidden /> {amount == null ? t("claim.changeAmount") : t("claim.useClaimed")}
        </Button>
      </div>
    </section>
  );
  const notOpen = !open ? (
    <section className={card}><p className="text-body">{claim.status === "confirmed" ? t("claim.doneConfirmed") : t("claim.doneRejected")}</p></section>
  ) : !customer ? (
    <section className={card}><p className="text-body">{t("claim.removed")}</p><Button variant="outline" className="text-danger" onClick={() => setRejecting(true)}>{t("claim.notReceived")}</Button></section>
  ) : null;

  return (
    <>
      {desktop ? (
        <div className="grid grid-cols-2 items-start gap-5">{claimCard}{effect || notOpen}</div>
      ) : (
        <>{claimCard}{effect || notOpen}</>
      )}
      <BottomSheet
        open={rejecting}
        onOpenChange={setRejecting}
        title={t("claim.rejectTitle")}
        description={t("claim.rejectBody", { name: customer?.name ?? t("claim.theCustomerLower") })}
        footer={<Button size="lg" block variant="destructive" onClick={reject}>{t("claim.markNotReceived")}</Button>}
      >
        <div className="px-4 sm:px-0">
          <FormField label={t("claim.reasonLabel")}>
            <Input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("claim.reasonPlaceholder")} />
          </FormField>
        </div>
      </BottomSheet>
    </>
  );
}
