import { creditProblem, deliveryAmount, formatPaise, formatQty, parseRupees, type Complaint, type Customer, type Delivery } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, doc, getDoc, limit, onSnapshot, query, where } from "firebase/firestore";
import { ArrowLeft, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BottomSheet } from "@/components/app/BottomSheet";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwner } from "@/features/owner/owner-context";
import { db } from "@/lib/firebase";
import { loadRates } from "./data";
import { creditComplaint, dismissComplaint } from "./ledger";

type Row = Complaint & { id: string };
const day = (d: string) => format(parseISO(d), "EEE d MMM");

/** Open "Not received" complaints (the dashboard's attention list links here). One live listener, 50 docs at most, only while open. */
function useOpenComplaints(bid: string) {
  const [state, setState] = useState<{ rows: Row[]; error: boolean } | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "businesses", bid, "complaints"), where("status", "==", "open"), limit(50)),
        (snap) => setState({ rows: snap.docs.map((d) => ({ ...(d.data() as Complaint), id: d.id })).sort((a, b) => a.date.localeCompare(b.date)), error: false }),
        () => setState({ rows: [], error: true }),
      ),
    [bid],
  );
  return state;
}

/**
 * Not received complaints, owner side. "Credit the day" writes a ledger adjustment (reusing the Step 2 ledger code:
 * entry, dues cache and the complaint's resolution in one batch, deterministic ids), so one complaint can be credited
 * once only. The amount starts at what that day's delivery was worth (from its delivery doc and the rate of the day)
 * and can be changed for a short delivery.
 */
export default function ComplaintsPage() {
  const { t } = useTranslation(["billing", "common"]);
  const { base } = useOwner();
  const navigate = useNavigate();
  const state = useOpenComplaints(base.bid);
  const [open, setOpen] = useState<Row | null>(null);
  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="ghost" aria-label={t("common:back")} onClick={() => navigate(`/o/${base.bid}/dashboard`)}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">{t("complaints.title")}</h1>
        <p className="truncate text-caption text-muted-foreground">{t("complaints.sub")}</p>
      </div>
    </header>
  );
  if (state?.error) return <>{head}<EmptyState title={t("complaints.loadError")} body={t("checkConnection")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (!state) return <>{head}<p className="text-muted-foreground" aria-busy>{t("loading")}</p></>;
  return (
    <>
      {head}
      {state.rows.length === 0 ? (
        <EmptyState title={t("complaints.none")} body={t("complaints.noneBody")} />
      ) : (
        <div className="rounded-[14px] border border-border bg-surface px-4">
          {state.rows.map((r) => (
            <AttentionRowButton key={r.id} onClick={() => setOpen(r)} title={`${r.customerName} · ${day(r.date)}`} sub={`${r.reason}${r.note ? `: ${r.note}` : ""}`} />
          ))}
        </div>
      )}
      <ResolveSheet key={open?.id ?? "none"} row={open} onClose={() => setOpen(null)} />
    </>
  );
}

function AttentionRowButton({ onClick, title, sub }: { onClick: () => void; title: string; sub: string }) {
  const { t } = useTranslation("billing");
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 border-t border-border py-2 text-left first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block text-row font-bold">{title}</span>
        <span className="block truncate text-caption text-muted-foreground">{sub}</span>
      </span>
      <span className="text-label font-bold text-primary">{t("page.open")}</span>
    </button>
  );
}

type Loaded = { customer: (Customer & { id: string }) | null; delivery: Delivery | null; worth: number };

function ResolveSheet({ row, onClose }: { row: Row | null; onClose: () => void }) {
  const { t } = useTranslation("billing");
  const { base } = useOwner();
  const [data, setData] = useState<Loaded | "error" | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!row) return;
    let live = true;
    (async () => {
      const [c, d, rates] = await Promise.all([
        getDoc(doc(db, "businesses", base.bid, "customers", row.customerId)),
        getDoc(doc(db, "businesses", base.bid, "deliveries", `${row.date}_${row.customerId}`)),
        loadRates(base.bid),
      ]);
      const delivery = d.exists() ? (d.data() as Delivery) : null;
      const worth = delivery ? Math.round(deliveryAmount(delivery, rates).paise) : 0;
      return { customer: c.exists() ? { id: c.id, ...(c.data() as Customer) } : null, delivery, worth };
    })()
      .then((v) => {
        if (!live) return;
        setData(v);
        setAmount(v.worth > 0 ? String(v.worth / 100) : "");
      })
      .catch(() => live && setData("error"));
    return () => {
      live = false;
    };
  }, [row, base.bid]);

  if (!row) return <BottomSheet open={false} onOpenChange={onClose} title="">{null}</BottomSheet>;
  const what = data && data !== "error" && data.delivery ? data.delivery.lines.map((l) => `${l.itemName} ${formatQty(l.delivered ?? l.qty)} ${l.unit}`).join(", ") : "";
  const credit = () => {
    if (!data || data === "error" || !data.customer) return;
    const paise = parseRupees(amount) ?? 0;
    const problem = creditProblem(data.delivery, data.worth, paise);
    if (problem) return setError(problem);
    creditComplaint(base.bid, data.customer, row, paise, what);
    toast.success(t("complaints.credited", { amount: formatPaise(paise), name: row.customerName }));
    onClose();
  };
  const dismiss = () => {
    dismissComplaint(base.bid, row.id);
    toast.success(t("complaints.closed"));
    onClose();
  };
  const ready = data && data !== "error";
  // A day that is not billed (or already credited) cannot be credited: the bill already leaves it out (LATER 36c).
  const blocked = ready ? creditProblem(data.delivery, data.worth, 1) : null;
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${row.customerName} · ${day(row.date)}`}
      description={`${row.reason}${row.note ? `: ${row.note}` : ""}`}
      footer={
        <>
          <Button size="lg" block disabled={!ready || !data.customer || !!blocked} onClick={credit}><Check aria-hidden /> {t("complaints.credit")}</Button>
          <Button size="lg" block variant="outline" onClick={dismiss}>{t("complaints.closeNoCredit")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 px-4 pb-2 sm:px-0">
        {data === "error" && <p role="alert" className="text-caption text-danger">{t("complaints.deliveryError")}</p>}
        {data === null && <p className="text-caption text-muted-foreground" aria-busy>{t("loading")}</p>}
        {ready && (
          <>
            <p className="text-caption text-muted-foreground">
              {data.delivery
                ? `${what || t("complaints.noItems")} · ${t("complaints.marked", { status: t(`complaints.st.${data.delivery.status}`) })}${data.worth ? `, ${t("complaints.billed", { amount: formatPaise(data.worth) })}` : ""}`
                : t("complaints.noRecord")}
            </p>
            {!data.customer && <p className="text-caption text-danger">{t("complaints.removed")}</p>}
            {blocked && <p role="alert" className="text-caption text-danger">{blocked}</p>}
            <FormField label={t("complaints.amount")} error={error}>
              <Input inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} placeholder={t("complaints.amountPlaceholder")} />
            </FormField>
            <p className="text-meta text-muted-foreground">{t("complaints.ledgerNote", { month: format(parseISO(row.date), "MMMM") })}</p>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
