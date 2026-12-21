import { parseRupees, type Customer, type Plan, type PlanLine, type Schedule } from "@doordelee/shared";
import { addMonths, format } from "date-fns";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Pencil, Phone, Plus, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { addDue, changePlan, loadDues, loadPlan, removeCustomer } from "./data";
import { PlanEditor } from "./PlanEditor";
import { describePlan } from "./plan-text";

type Due = Awaited<ReturnType<typeof loadDues>>[number];

/** Customer detail (D2): plan, what they owe, and the owner's actions. The delivery calendar arrives with Today (Step 5). */
export default function CustomerDetailPage() {
  const { id = "" } = useParams();
  const { base } = useOwner();
  const navigate = useNavigate();
  const [c, setC] = useState<Customer | null | undefined>(undefined);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [dues, setDues] = useState<Due[]>([]);
  const [sheet, setSheet] = useState<"plan" | "due" | null>(null);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    const [s, p, d] = await Promise.all([getDoc(doc(db, "businesses", base.bid, "customers", id)), loadPlan(base.bid, id), loadDues(base.bid, id)]);
    setC(s.exists() && s.get("status") !== "removed" ? (s.data() as Customer) : null);
    setPlan(p);
    setDues(d);
  }, [base.bid, id]);
  useEffect(() => {
    // One-off fetch on mount; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (c === undefined) return <p className="text-muted-foreground" aria-busy>Loading…</p>;
  if (c === null) return <p className="py-10 text-center text-muted-foreground">This customer was not found.</p>;

  const area = base.areas.find((a) => a.id === c.areaId);
  const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
  const spot = c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? `House ${c.houseNo}` : "";
  const balance = dues.reduce((n, d) => n + d.amountPaise, 0);
  const periodLabel = (p: string) => (p === "before" ? "Before using DoorDelee" : format(new Date(`${p}-01`), "MMMM yyyy"));

  return (
    <>
      <header className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate(`/o/${base.bid}/customers`)}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-heading break-words">{c.name}</h1>
          <p className="text-caption text-muted-foreground">{[area?.name, spot].filter(Boolean).join(" · ")}</p>
        </div>
        {c.phone && <Button size="icon" variant="outline" aria-label={`Call ${c.name}`} nativeButton={false} render={<a href={`tel:+91${c.phone}`} />}><Phone /></Button>}
      </header>

      <div className="grid items-start gap-4 min-[1200px]:grid-cols-2">
        <StepCard>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-group">Default order</h2>
              <p className="text-body">{plan ? describePlan(base.items, plan.items, plan.schedule) : "No default order yet"}</p>
              {plan && <p className="text-caption text-muted-foreground">From {format(new Date(plan.effectiveFrom), "d MMM yyyy")}</p>}
            </div>
            <Button size="sm" variant="outline" onClick={() => setSheet("plan")}><Pencil aria-hidden /> Change plan</Button>
          </div>
        </StepCard>

        <StepCard>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-group">Outstanding</h2>
              <AmountText paise={balance} size="amount" tone={balance > 0 ? "due" : "default"} />
            </div>
            {balance > 0 ? <StatusChip tone="pending">Due</StatusChip> : <StatusChip status="paid" />}
          </div>
          {dues.length > 0 && (
            <ul className="flex flex-col divide-y divide-border">
              {dues.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 text-caption">
                    <span className="block font-semibold">Previous due · {periodLabel(d.period)}</span>
                    {d.note && <span className="block text-muted-foreground">{d.note}</span>}
                  </span>
                  <AmountText paise={d.amountPaise} />
                </li>
              ))}
            </ul>
          )}
          <Button variant="secondary" className="bg-success-bg text-primary" onClick={() => setSheet("due")}><Plus aria-hidden /> Add previous due</Button>
          <p className="text-caption text-muted-foreground">Bills and payments appear here once billing is on.</p>
        </StepCard>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button className="col-span-2" onClick={() => navigate(`/o/${base.bid}/customers/${id}/bill`)}><Send aria-hidden /> WhatsApp bill</Button>
        <Button variant="outline" onClick={() => navigate(`/o/${base.bid}/customers/${id}/edit`)}><Pencil aria-hidden /> Edit details</Button>
        <Button variant="destructive" onClick={() => setConfirm(true)}><Trash2 aria-hidden /> Remove</Button>
      </div>

      <BottomSheet open={sheet === "plan"} onOpenChange={(o) => !o && setSheet(null)} title="Change plan" description="The new plan starts today. Past deliveries are not changed.">
        {sheet === "plan" && (
          <PlanForm
            key="plan"
            initial={plan}
            onSave={(lines, schedule) => {
              changePlan(base.bid, base.tz, id, c.linkedUid, schedule, lines);
              setSheet(null);
              toast.success("Plan updated");
              setTimeout(() => void load(), 400);
            }}
          />
        )}
      </BottomSheet>
      <BottomSheet open={sheet === "due"} onOpenChange={(o) => !o && setSheet(null)} title="Add previous due" description="Added to what they already owe.">
        {sheet === "due" && (
          <DueForm
            onSave={async (d) => {
              await addDue(base.bid, id, c.linkedUid, d);
              setSheet(null);
              toast.success("Due added");
              setTimeout(() => void load(), 400);
            }}
          />
        )}
      </BottomSheet>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Remove ${c.name}?`}
        body="They disappear from your customer list. Their money records are kept."
        confirmLabel="Remove customer"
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
  const { base } = useOwner();
  const [lines, setLines] = useState<PlanLine[]>(initial?.items ?? []);
  const [schedule, setSchedule] = useState<Schedule>(initial?.schedule ?? { kind: "daily" });
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <PlanEditor items={base.items} lines={lines} schedule={schedule} onLines={setLines} onSchedule={setSchedule} />
      <Button size="lg" onClick={() => onSave(lines, schedule)}>Save plan</Button>
    </div>
  );
}

function DueForm({ onSave }: { onSave: (d: { amountPaise: number; period: string; note: string }) => Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState("before");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = addMonths(new Date(), -i);
    return { value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy") };
  });
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <FormField label="Amount" error={error}>
        <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
      </FormField>
      <FormField label="For month">
        <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="before">Before using DoorDelee</option>
          {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Select>
      </FormField>
      <FormField label="Note (optional)">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. pending since Diwali" />
      </FormField>
      <Button
        size="lg"
        onClick={() => {
          const p = parseRupees(amount);
          if (p == null) return setError("Enter an amount like 1200");
          void onSave({ amountPaise: p, period, note: note.trim() });
        }}
      >
        Add due
      </Button>
    </div>
  );
}
