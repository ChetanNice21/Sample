import { COMPLAINT_REASONS, canComplain, formatPaise, formatQty, today, type Complaint, type ComplaintReason } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCustomer } from "./context";
import { loadComplaint, sendComplaint, useMonthDeliveries } from "./data";

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";

/**
 * C5: "Not received?" for one delivery day, sent to that vendor only. One complaint per day. The vendor sees it on
 * their attention list and can credit the day or call you; once decided, this screen shows what happened.
 */
export default function NotReceivedPage() {
  const { uid, name, vendor: v, now } = useCustomer();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const date = params.get("d") ?? "";
  const day = today(undefined, now);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && canComplain(date, day);
  const [reason, setReason] = useState<ComplaintReason>("Not delivered");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<(Complaint & { id: string }) | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const { byVendor } = useMonthDeliveries(uid, `${date.slice(0, 7)}-01`, `${date.slice(0, 7)}-31`);
  const doc = valid ? byVendor[v.bid]?.find((d) => d.date === date) : undefined;

  useEffect(() => {
    if (!valid) return;
    let live = true;
    loadComplaint(v.bid, v.customerId, date).then((c) => live && setSent(c)).catch(() => live && setSent(null));
    return () => {
      live = false;
    };
  }, [valid, v.bid, v.customerId, date]);

  const send = async () => {
    setBusy(true);
    try {
      await sendComplaint(v, uid, name, { date, reason, note });
      toast.success(`Sent to ${v.name}`);
      navigate(`/c/calendar?v=${v.bid}`);
    } catch {
      toast.error("Could not send. You may have already sent one for this day.");
      setBusy(false);
    }
  };

  const lines = doc ? doc.lines.map((l) => `${l.itemName} ${formatQty(l.delivered ?? l.qty)} ${l.unit}`).join(", ") : "";
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <header className="flex items-center gap-3">
        <Link to={`/c/calendar?v=${v.bid}`} aria-label="Back" className="grid size-11 place-items-center rounded-full hover:bg-surface2">
          <ArrowLeft className="size-6" />
        </Link>
        <div>
          <h1 className="font-display text-heading leading-tight">Not received?</h1>
          <p className="text-caption text-muted-foreground">{valid ? `${format(parseISO(date), "EEE d MMM")} · ${v.name}` : v.name}</p>
        </div>
      </header>
      {!valid ? (
        <section className={card}><p className="text-body">Pick a recent delivery day in your calendar to tell {v.name} it did not arrive.</p></section>
      ) : sent ? (
        <section className={card} aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-section">{sent.reason}</h2>
            <StatusChip tone={sent.status === "open" ? "pending" : "success"}>{sent.status === "open" ? "Sent to vendor" : sent.resolution === "credited" ? "Credited" : "Closed"}</StatusChip>
          </div>
          <p className="text-caption text-muted-foreground">
            {sent.status === "open"
              ? `${v.name} has your message. They can credit the day or call you.`
              : sent.resolution === "credited"
                ? `${v.name} credited ${formatPaise(sent.creditedPaise ?? 0)} to your account. It reduces what you owe.`
                : `${v.name} closed this without a credit. Please call them if you still have a problem.`}
          </p>
        </section>
      ) : (
        <>
          <section className={card}>
            <h2 className="font-display text-section">What happened?</h2>
            <ChipGroup label="What happened">
              {COMPLAINT_REASONS.map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>)}
            </ChipGroup>
            <FormField label="Note (optional)">
              <Input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tell the vendor more" />
            </FormField>
          </section>
          <section className={card}>
            <p className="text-row font-bold">{lines || "Delivery"}</p>
            <p className="text-caption text-muted-foreground">Sent only to {v.name}. They can credit the day or call you.</p>
          </section>
          <Button size="lg" block disabled={busy || sent === undefined} onClick={() => void send()}><Send aria-hidden /> Send to {v.name}</Button>
        </>
      )}
    </div>
  );
}
