import { allocateDues, dueFields, parseRupees, type Customer, type DuesCache, type Plan, type PlanLine, type Schedule } from "@doordelee/shared";
import { periodLabel as monthLabel } from "@/i18n/format";
import { addMonths } from "date-fns";
import { format } from "@/i18n/date";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Pencil, Phone, Plus, Receipt, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { AmountText } from "@/components/app/AmountText";
import { BottomSheet } from "@/components/app/BottomSheet";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { FormField } from "@/components/app/FormField";
import { Select } from "@/components/app/SelectField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StepCard } from "@/features/setup/WizardLayout";
import { useOwner } from "@/features/owner/owner-context";
import { db } from "@/lib/firebase";
import { addAdjustment, loadLedger, repairDuesIfNeeded, type LedgerEntry } from "@/features/billing/ledger";
import { addDue, changePlan, loadPlan, removeCustomer } from "./data";
import { PlanEditor } from "./PlanEditor";
import { describePlan } from "./plan-text";

const ENTRY_KEY = { bill: "entryBill", payment: "entryPayment", openingDue: "entryOpeningDue", adjustment: "entryAdjustment", reversal: "entryReversal" } as const;
const ms = (at: unknown) => (at as { toMillis?: () => number } | null)?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;

/** Customer detail (D2): plan, what they owe, and the owner's actions. The delivery calendar arrives with Today (Step 5). */
export default function CustomerDetailPage() {
  const { t } = useTranslation(["customers", "common"]);
  const { id = "" } = useParams();
  const { base } = useOwner();
  const navigate = useNavigate();
  const [c, setC] = useState<Customer | null | undefined>(undefined);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [dues, setDues] = useState<DuesCache | null>(null);
  const [sheet, setSheet] = useState<"plan" | "due" | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    const [s, p, l] = await Promise.all([getDoc(doc(db, "businesses", base.bid, "customers", id)), loadPlan(base.bid, id), loadLedger(base.bid, id)]);
    setC(s.exists() && s.get("status") !== "removed" ? (s.data() as Customer) : null);
    setPlan(p);
    setLedger([...l.entries].sort((a, b) => ms(b.createdAt) - ms(a.createdAt)));
    // The ledger is the truth; the cache on the customer doc is fixed here if it ever drifted.
    if (s.exists()) setDues(repairDuesIfNeeded(base.bid, id, s.get("dues") as DuesCache | undefined, l));
  }, [base.bid, id]);
  useEffect(() => {
    // One-off fetch on mount; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (c === undefined) return <p className="text-muted-foreground" aria-busy>{t("loading")}</p>;
  if (c === null) return <p className="py-10 text-center text-muted-foreground">{t("notFound")}</p>;

  const area = base.areas.find((a) => a.id === c.areaId);
  const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
  const spot = c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? t("houseSpot", { n: c.houseNo }) : "";
  const balance = dueFields(dues).duePaise;
  const unpaid = allocateDues(ledger, "9999-99").rows;
  const periodLabel = (p: string) => (p === "before" ? t("beforeUsing") : monthLabel(p));
  const entryText = (e: LedgerEntry) => {
    if (e.type === "payment") return `${t("entryPayment")} · ${e.paidOn ? format(new Date(e.paidOn), "d MMM yyyy") : periodLabel(e.period)}${e.method ? ` · ${e.method === "upi" ? "UPI" : e.method === "cash" ? t("methodCash") : t("methodOther")}` : ""}`;
    if (e.type === "adjustment") return `${e.amountPaise < 0 ? t("discount") : t("extraCharge")} · ${periodLabel(e.period)}`;
    const key = ENTRY_KEY[e.type as keyof typeof ENTRY_KEY];
    return `${key ? t(key) : e.type} · ${periodLabel(e.period)}`;
  };
  const entries = showAll ? ledger : ledger.slice(0, 8);
  const customer = { id, linkedUid: c.linkedUid, dues };

  return (
    <>
      <header className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label={t("common:back")} onClick={() => navigate(`/o/${base.bid}/customers`)}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-heading break-words">{c.name}</h1>
          <p className="text-caption text-muted-foreground">{[area?.name, spot].filter(Boolean).join(" · ")}</p>
        </div>
        {c.phone && <Button size="icon" variant="outline" aria-label={t("callName", { name: c.name })} nativeButton={false} render={<a href={`tel:+91${c.phone}`} />}><Phone /></Button>}
      </header>

      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <StepCard>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-group">{t("defaultOrder")}</h2>
              <p className="text-body">{plan ? describePlan(base.items, plan.items, plan.schedule) : t("noDefaultOrderYet")}</p>
              {plan && <p className="text-caption text-muted-foreground">{t("fromDate", { date: format(new Date(plan.effectiveFrom), "d MMM yyyy") })}</p>}
            </div>
            <Button size="sm" variant="outline" onClick={() => setSheet("plan")}><Pencil aria-hidden /> {t("changePlan")}</Button>
          </div>
        </StepCard>

        <StepCard>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-group">{balance < 0 ? t("advancePaid") : t("outstanding")}</h2>
              <AmountText paise={Math.abs(balance)} size="amount" tone={balance > 0 ? "due" : balance < 0 ? "credit" : "default"} />
            </div>
            {balance > 0 ? <StatusChip tone="pending">{t("due")}</StatusChip> : <StatusChip status="paid" />}
          </div>
          {unpaid.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-label font-semibold text-muted-foreground">{t("unpaidByMonth")}</h3>
              <ul className="flex flex-col divide-y divide-border">
                {unpaid.map((r) => (
                  <li key={r.period} className="flex items-center justify-between gap-3 py-2 text-caption">
                    <span>{periodLabel(r.period)}{r.paid > 0 ? ` ${t("partPaid")}` : ""}</span>
                    <AmountText paise={r.due} tone="due" />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => navigate(`/o/${base.bid}/customers/${id}/pay`)}><Receipt aria-hidden /> {t("recordPayment")}</Button>
            <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => setSheet("due")}><Plus aria-hidden /> {t("dueOrCorrection")}</Button>
          </div>
        </StepCard>
      </div>

      {ledger.length > 0 && (
        <StepCard title={t("statement")} hint={t("statementHint")}>
          <ul className="flex flex-col divide-y divide-border">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 text-caption">
                  <span className="block font-semibold">{entryText(e)}</span>
                  {e.note && <span className="block text-muted-foreground">{e.note}</span>}
                </span>
                <AmountText paise={e.amountPaise} tone={e.amountPaise < 0 ? "credit" : "default"} />
              </li>
            ))}
          </ul>
          {ledger.length > entries.length && <Button variant="outline" onClick={() => setShowAll(true)}>{t("showAllN", { count: ledger.length })}</Button>}
        </StepCard>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Button className="col-span-2" onClick={() => navigate(`/o/${base.bid}/customers/${id}/bill`)}><Send aria-hidden /> {t("whatsappBill")}</Button>
        <Button variant="outline" onClick={() => navigate(`/o/${base.bid}/customers/${id}/edit`)}><Pencil aria-hidden /> {t("editDetails")}</Button>
        <Button variant="destructive" onClick={() => setConfirm(true)}><Trash2 aria-hidden /> {t("remove")}</Button>
      </div>

      <BottomSheet open={sheet === "plan"} onOpenChange={(o) => !o && setSheet(null)} title={t("changePlan")} description={t("planSheetDesc")}>
        {sheet === "plan" && (
          <PlanForm
            key="plan"
            initial={plan}
            onSave={(lines, schedule) => {
              changePlan(base.bid, base.tz, id, c.linkedUid, schedule, lines);
              setSheet(null);
              toast.success(t("planUpdated"));
              setTimeout(() => void load(), 400);
            }}
          />
        )}
      </BottomSheet>
      <BottomSheet open={sheet === "due"} onOpenChange={(o) => !o && setSheet(null)} title={t("dueOrCorrection")} description={t("dueSheetDesc")}>
        {sheet === "due" && (
          <DueForm
            onSave={(kind, d) => {
              if (kind === "due") addDue(base.bid, customer, d);
              else addAdjustment(base.bid, customer, kind === "discount" ? -d.amountPaise : d.amountPaise, d.period, d.note);
              setSheet(null);
              toast.success(kind === "discount" ? t("discountAdded") : kind === "charge" ? t("chargeAdded") : t("dueAdded"));
              setTimeout(() => void load(), 400);
            }}
          />
        )}
      </BottomSheet>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("removeTitle", { name: c.name })}
        body={t("removeBody")}
        confirmLabel={t("removeConfirm")}
        destructive
        onConfirm={() => {
          removeCustomer(base.bid, id);
          navigate(`/o/${base.bid}/customers`, { replace: true });
        }}
      />
    </>
  );
}

function PlanForm({ initial, onSave }: { initial: Plan | null; onSave: (l: PlanLine[], s: Schedule) => void }) {
  const { t } = useTranslation(["customers", "common"]);
  const { base } = useOwner();
  const [lines, setLines] = useState<PlanLine[]>(initial?.items ?? []);
  const [schedule, setSchedule] = useState<Schedule>(initial?.schedule ?? { kind: "daily" });
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <PlanEditor items={base.items} lines={lines} schedule={schedule} onLines={setLines} onSchedule={setSchedule} />
      <Button size="lg" onClick={() => onSave(lines, schedule)}>{t("savePlan")}</Button>
    </div>
  );
}

type DueKind = "due" | "charge" | "discount";

function DueForm({ onSave }: { onSave: (kind: DueKind, d: { amountPaise: number; period: string; note: string }) => void }) {
  const { t } = useTranslation(["customers", "common"]);
  const [kind, setKind] = useState<DueKind>("due");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("before");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = addMonths(new Date(), -i);
    return { value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy") };
  });
  const pickKind = (k: DueKind) => {
    setKind(k);
    if (k !== "due" && period === "before") setPeriod(months[0]!.value);
  };
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <FormField label={t("whatIsIt")}>
        <Select value={kind} onChange={(e) => pickKind(e.target.value as DueKind)}>
          <option value="due">{t("kindDue")}</option>
          <option value="charge">{t("kindCharge")}</option>
          <option value="discount">{t("kindDiscount")}</option>
        </Select>
      </FormField>
      <FormField label={t("amount")} error={error}>
        <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
      </FormField>
      <FormField label={t("forMonth")}>
        <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
          {kind === "due" && <option value="before">{t("beforeUsing")}</option>}
          {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Select>
      </FormField>
      <FormField label={kind === "due" ? t("noteOptional") : t("noteChargeLabel")}>
        <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={kind === "discount" ? t("discountPh") : t("noteDuePh")} />
      </FormField>
      <Button
        size="lg"
        onClick={() => {
          const p = parseRupees(amount);
          if (p == null) return setError(t("errAmount"));
          onSave(kind, { amountPaise: p, period, note: note.trim() });
        }}
      >
        {kind === "discount" ? t("addDiscount") : kind === "charge" ? t("addCharge") : t("addDue")}
      </Button>
    </div>
  );
}
