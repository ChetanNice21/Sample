import { formatPaise, parseRupees, paymentPreview, periodRank, today as todayKey, type Customer } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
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
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={back}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">Record payment</h1>
        <p className="truncate text-caption text-muted-foreground">{c && c !== "error" ? `${c.name} · ${base.name}` : base.name}</p>
      </div>
    </header>
  );
  if (c === "error") return <>{head}<EmptyState title="Could not load the customer" body="Check your connection and try again." action={<Button onClick={() => location.reload()}>Try again</Button>} /></>;
  if (c === null) return <>{head}<p className="py-10 text-center text-muted-foreground">This customer was not found.</p></>;
  if (!c) return <>{head}<p className="text-muted-foreground" aria-busy>Loading…</p></>;
  return <>{head}<PaymentForm c={c} onDone={back} /></>;
}

/** The D3 form for a loaded customer (split out so it can be previewed without Firestore). */
export function PaymentForm({ c, onDone }: { c: Row; onDone: () => void }) {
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
    { label: `Full ${formatPaise(outstanding)}`, v: outstanding },
    ...(outstanding >= 200 ? [{ label: `Half ${formatPaise(Math.round(outstanding / 200) * 100)}`, v: Math.round(outstanding / 200) * 100 }] : []),
    ...(outstanding > 100000 ? [{ label: "₹1,000", v: 100000 }] : []),
  ] : [];
  const fill = (v: number) => {
    setAmount(String(v / 100));
    setError("");
  };

  const save = () => {
    if (paise == null) return setError("Enter an amount like 1200");
    if (!paidOn || paidOn > today) return setError("Pick a date that is not in the future");
    recordPayment(base.bid, c, { amountPaise: paise, method, paidOn, note: note.trim() });
    toast.success(`Payment of ${formatPaise(paise)} saved`);
    onDone();
  };

  // No desktop board for D3: keep the phone layout, one readable column.
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4">
      <StepCard>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-caption text-muted-foreground">{outstanding < 0 ? "Advance" : "Outstanding"}</p>
            <AmountText paise={Math.abs(outstanding)} size="amount" tone={outstanding < 0 ? "credit" : "default"} />
          </div>
          {latest && c.dues?.debits[latest] ? (
            <div className="text-right">
              <p className="text-caption text-muted-foreground">{latest === "before" ? "Earlier dues" : `${periodLabel(latest).split(" ")[0]} bill`}</p>
              <AmountText paise={c.dues.debits[latest]!} />
            </div>
          ) : null}
        </div>
      </StepCard>
      <StepCard>
        <FormField label="Amount received" error={error}>
          <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
        </FormField>
        {quick.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-label font-semibold text-muted-foreground">Quick fill</p>
            <ChipGroup label="Quick fill">
              {quick.map((q) => <Chip key={q.label} selected={paise === q.v} onClick={() => fill(q.v)}>{q.label}</Chip>)}
            </ChipGroup>
          </div>
        )}
      </StepCard>
      <StepCard>
        <div className="flex flex-col gap-2">
          <p className="text-label font-semibold text-muted-foreground">Paid by</p>
          <SegmentedControl label="Paid by" options={[{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }]} value={method} onChange={setMethod} />
        </div>
        <FormField label="Date">
          <Input type="date" max={today} value={paidOn} onChange={(e) => { setPaidOn(e.target.value); setError(""); }} />
        </FormField>
        <FormField label="Note (optional)">
          <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid at door" />
        </FormField>
      </StepCard>
      <StepCard>
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-row font-bold">{after < 0 ? "Advance after this payment" : "Balance after this payment"}</p>
          <AmountText paise={Math.abs(after)} tone={after <= 0 ? "credit" : "due"} className="text-row" />
        </div>
        {preview && preview.rows.length > 0 && (
          <p className="text-caption text-muted-foreground">
            Applies to the oldest dues first: {preview.rows.map((r) => `${r.period === "before" ? "earlier dues" : periodLabel(r.period, false)} ${r.cleared ? "cleared" : `${formatPaise(r.applied)} paid`}`).join(", ")}.
          </p>
        )}
        <p className="text-caption text-muted-foreground">Any balance or advance carries into next month automatically.</p>
      </StepCard>
      <Button size="lg" onClick={save}><Check aria-hidden /> Save payment</Button>
      {paidOn !== today && paidOn <= today && <p className="text-caption text-muted-foreground">Recorded as received on {format(parseISO(paidOn), "d MMM yyyy")}.</p>}
    </div>
  );
}
