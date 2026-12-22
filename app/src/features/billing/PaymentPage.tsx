import { formatPaise, parseRupees, paymentPreview, periodRank, today as todayKey, type Customer } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwner } from "@/features/owner/owner-context";
import { StepCard } from "@/features/setup/WizardLayout";
import { db } from "@/lib/firebase";
import { recordPayment } from "./ledger";

type Row = Customer & { id: string };

/**
 * Record payment (D3): money the owner received, as a payment entry in the ledger. It applies to the oldest dues
 * first; partial payments are fine and any extra is kept as an advance. Works offline (saved when back online).
 */
export default function PaymentPage() {
  const { t } = useTranslation(["billing", "common"]);
  const { id = "" } = useParams();
  const { base } = useOwner();
  const navigate = useNavigate();
  const [c, setC] = useState<Row | null | undefined | "error">(undefined);

  useEffect(() => {
    let live = true;
    getDoc(doc(db, "businesses", base.bid, "customers", id))
      .then((s) => live && setC(s.exists() && s.get("status") !== "removed" ? { id: s.id, ...(s.data() as Customer) } : null))
      .catch(() => live && setC("error"));
    return () => {
      live = false;
    };
  }, [base.bid, id]);

  const back = () => navigate(`/o/${base.bid}/customers/${id}`);
  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={back}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">{t("pay.title")}</h1>
        <p className="truncate text-caption text-muted-foreground">{c && c !== "error" ? `${c.name} · ${base.name}` : base.name}</p>
      </div>
    </header>
  );
  if (c === "error") return <>{head}<EmptyState title={t("pay.loadError")} body={t("checkConnection")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (c === null) return <>{head}<p className="py-10 text-center text-muted-foreground">{t("bill.notFound")}</p></>;
  if (!c) return <>{head}<p className="text-muted-foreground" aria-busy>{t("loading")}</p></>;
  return <>{head}<PaymentForm c={c} onDone={back} /></>;
}

/** The D3 form for a loaded customer (split out so it can be previewed without Firestore). */
export function PaymentForm({ c, onDone }: { c: Row; onDone: () => void }) {
  const { t } = useTranslation("billing");
  const { base } = useOwner();
  const today = todayKey(base.tz);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "upi">("cash");
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const outstanding = c.duePaise ?? 0;
  const latest = Object.keys(c.dues?.debits ?? {}).sort((a, b) => periodRank(b).localeCompare(periodRank(a)))[0];
  const paise = parseRupees(amount);
  const after = outstanding - (paise ?? 0);
  const preview = paise ? paymentPreview(c.dues, paise) : null;
  const quick = outstanding > 0 ? [
    { label: t("pay.full", { amount: formatPaise(outstanding) }), v: outstanding },
    ...(outstanding >= 200 ? [{ label: t("pay.half", { amount: formatPaise(Math.round(outstanding / 200) * 100) }), v: Math.round(outstanding / 200) * 100 }] : []),
    ...(outstanding > 100000 ? [{ label: "₹1,000", v: 100000 }] : []),
  ] : [];
  const fill = (v: number) => {
    setAmount(String(v / 100));
    setError("");
  };

  const save = () => {
    if (paise == null) return setError(t("pay.amountError"));
    if (!paidOn || paidOn > today) return setError(t("pay.dateError"));
    recordPayment(base.bid, c, { amountPaise: paise, method, paidOn, note: note.trim() });
    toast.success(t("pay.saved", { amount: formatPaise(paise) }));
    onDone();
  };

  // No desktop board for D3: keep the phone layout, one readable column.
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4">
      <StepCard>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-caption text-muted-foreground">{outstanding < 0 ? t("pay.advance") : t("pay.outstanding")}</p>
            <AmountText paise={Math.abs(outstanding)} size="amount" tone={outstanding < 0 ? "credit" : "default"} />
          </div>
          {latest && c.dues?.debits[latest] ? (
            <div className="text-right">
              <p className="text-caption text-muted-foreground">{latest === "before" ? periodLabel(latest) : t("pay.monthBill", { month: periodLabel(latest).split(" ")[0] })}</p>
              <AmountText paise={c.dues.debits[latest]!} />
            </div>
          ) : null}
        </div>
      </StepCard>
      <StepCard>
        <FormField label={t("pay.amountReceived")} error={error}>
          <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
        </FormField>
        {quick.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-label font-semibold text-muted-foreground">{t("pay.quickFill")}</p>
            <ChipGroup label={t("pay.quickFill")}>
              {quick.map((q) => <Chip key={q.label} selected={paise === q.v} onClick={() => fill(q.v)}>{q.label}</Chip>)}
            </ChipGroup>
          </div>
        )}
      </StepCard>
      <StepCard>
        <div className="flex flex-col gap-2">
          <p className="text-label font-semibold text-muted-foreground">{t("pay.paidBy")}</p>
          <SegmentedControl label={t("pay.paidBy")} options={[{ value: "cash", label: t("pay.cash") }, { value: "upi", label: "UPI" }]} value={method} onChange={setMethod} />
        </div>
        <FormField label={t("pay.date")}>
          <Input type="date" max={today} value={paidOn} onChange={(e) => { setPaidOn(e.target.value); setError(""); }} />
        </FormField>
        <FormField label={t("pay.noteLabel")}>
          <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={t("pay.notePlaceholder")} />
        </FormField>
      </StepCard>
      <StepCard>
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-row font-bold">{after < 0 ? t("claim.advanceAfter") : t("pay.balanceAfter")}</p>
          <AmountText paise={Math.abs(after)} tone={after <= 0 ? "credit" : "due"} className="text-row" />
        </div>
        {preview && preview.rows.length > 0 && (
          <p className="text-caption text-muted-foreground">
            {t("pay.applies", { list: preview.rows.map((r) => `${r.period === "before" ? periodLabel(r.period).toLowerCase() : periodLabel(r.period, false)} ${r.cleared ? t("claim.cleared").toLowerCase() : t("pay.amountPaid", { amount: formatPaise(r.applied) })}`).join(", ") })}
          </p>
        )}
        <p className="text-caption text-muted-foreground">{t("pay.carries")}</p>
      </StepCard>
      <Button size="lg" onClick={save}><Check aria-hidden /> {t("pay.save")}</Button>
      {paidOn !== today && paidOn <= today && <p className="text-caption text-muted-foreground">{t("pay.receivedOn", { date: format(parseISO(paidOn), "d MMM yyyy") })}</p>}
    </div>
  );
}
