import { COMPLAINT_REASONS, canComplain, formatPaise, formatQty, today, type Complaint, type ComplaintReason } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCustomer } from "./context";
import { loadComplaint, sendComplaint, sendOrQueue, useMonthDeliveries } from "./data";

const REASON_KEY = { "Not delivered": "reason_notDelivered", "Less quantity": "reason_lessQuantity", "Wrong item": "reason_wrongItem", Other: "reason_other" } as const;

const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";

/**
 * C5: "Not received?" for one delivery day, sent to that vendor only. One complaint per day. The vendor sees it on
 * their attention list and can credit the day or call you; once decided, this screen shows what happened.
 */
export default function NotReceivedPage() {
  const { t } = useTranslation("customer");
  const reasonLabel = (r: string) => (r in REASON_KEY ? t(REASON_KEY[r as ComplaintReason]) : r);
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
      const r = await sendOrQueue(sendComplaint(v, uid, name, { date, reason, note }), () => toast.error(t("sendFailed")));
      toast.success(r === "sent" ? t("sentTo", { name: v.name }) : t("savedOffline"));
      navigate(`/c/calendar?v=${v.bid}`);
    } catch {
      toast.error(t("sendFailed"));
      setBusy(false);
    }
  };

  const lines = doc ? doc.lines.map((l) => `${l.itemName} ${formatQty(l.delivered ?? l.qty)} ${l.unit}`).join(", ") : "";
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <header className="flex items-center gap-3">
        <Link to={`/c/calendar?v=${v.bid}`} aria-label={t("back")} className="grid size-11 place-items-center rounded-full hover:bg-surface2">
          <ArrowLeft className="size-6" />
        </Link>
        <div>
          <h1 className="font-display text-heading leading-tight">{t("notReceivedLink")}</h1>
          <p className="text-caption text-muted-foreground">{valid ? `${format(parseISO(date), "EEE d MMM")} · ${v.name}` : v.name}</p>
        </div>
      </header>
      {!valid ? (
        <section className={card}><p className="text-body">{t("nrPickDay", { name: v.name })}</p></section>
      ) : sent ? (
        <section className={card} aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-section">{reasonLabel(sent.reason)}</h2>
            <StatusChip tone={sent.status === "open" ? "pending" : "success"}>{sent.status === "open" ? t("sentToVendor") : sent.resolution === "credited" ? t("credited") : t("closed")}</StatusChip>
          </div>
          <p className="text-caption text-muted-foreground">
            {sent.status === "open"
              ? t("nrOpenBody", { name: v.name })
              : sent.resolution === "credited"
                ? t("nrCreditedBody", { name: v.name, amount: formatPaise(sent.creditedPaise ?? 0) })
                : t("nrClosedBody", { name: v.name })}
          </p>
        </section>
      ) : (
        <>
          <section className={card}>
            <h2 className="font-display text-section">{t("whatHappened")}</h2>
            <ChipGroup label={t("whatHappened")}>
              {COMPLAINT_REASONS.map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{reasonLabel(r)}</Chip>)}
            </ChipGroup>
            <FormField label={t("noteOptional")}>
              <Input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("nrNotePlaceholder")} />
            </FormField>
          </section>
          <section className={card}>
            <p className="text-row font-bold">{lines || t("delivery")}</p>
            <p className="text-caption text-muted-foreground">{t("sentOnlyTo", { name: v.name })}</p>
          </section>
          <Button size="lg" block disabled={busy || sent === undefined} onClick={() => void send()}><Send aria-hidden /> {t("sendTo", { name: v.name })}</Button>
        </>
      )}
    </div>
  );
}
