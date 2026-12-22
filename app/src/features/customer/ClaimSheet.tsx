import { claimError, claimId, formatPaise, normalizeUtr, parseRupees, today as todayKey, type Paise } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BottomSheet } from "@/components/app/BottomSheet";
import { FormField } from "@/components/app/FormField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimTime } from "@/features/billing/claims";
import type { VendorData } from "./context";
import { sendClaim, type MyClaim } from "./pay";

/**
 * "I have paid": amount (prefilled), UTR (optional), the day paid and a note. Creates a payment claim only; the
 * vendor confirms it before the dues change. A claim that is already waiting or confirmed is not sent again.
 */
export function ClaimSheet({ open, onOpenChange, v, uid, customerName, suggestedPaise, claims, now }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  v: VendorData;
  uid: string;
  customerName: string;
  suggestedPaise: Paise;
  claims: MyClaim[];
  now: Date;
}) {
  const { t } = useTranslation("customer");
  const today = todayKey(undefined, now);
  const [amount, setAmount] = useState(suggestedPaise > 0 ? String(suggestedPaise / 100) : "");
  const [utr, setUtr] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ field: "amount" | "utr" | "date"; msg: string } | null>(null);

  const send = () => {
    const draft = { amountPaise: parseRupees(amount), utr: normalizeUtr(utr), paidOn };
    const err = claimError(draft, today);
    if (err) {
      // The shared checker returns English; pick the matching translated message.
      const field = /UTR/.test(err) ? "utr" : /day/.test(err) ? "date" : "amount";
      return setError({ field, msg: field === "utr" ? t("claimUtrErr") : field === "date" ? t("claimDateErr") : /large/.test(err) ? t("claimLargeErr") : t("claimAmountErr") });
    }
    const d = { ...draft, amountPaise: draft.amountPaise!, note: note.trim() || null };
    const same = claims.find((c) => c.id === claimId(v.customerId, d));
    if (same && same.status !== "rejected") {
      return setError({ field: d.utr ? "utr" : "amount", msg: same.status === "confirmed" ? t("alreadyConfirmed", { name: v.name }) : t("alreadyTold", { name: v.name }) });
    }
    sendClaim(v, uid, customerName, d);
    toast.success(navigator.onLine ? t("claimSent", { name: v.name }) : t("claimSavedOffline", { name: v.name }));
    onOpenChange(false);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("iHavePaid")}
      description={t("claimDesc", { name: v.name })}
      footer={<Button size="lg" block onClick={send}>{t("sendTo", { name: v.name })}</Button>}
    >
      <div className="flex flex-col gap-4 px-4 pb-2 sm:px-0">
        <FormField label={t("amountPaid")} error={error?.field === "amount" ? error.msg : undefined}>
          <Input inputMode="decimal" placeholder="₹ 0" value={amount} onChange={(e) => { setAmount(e.target.value); setError(null); }} />
        </FormField>
        <FormField label={t("utrLabel")} hint={t("utrHint")} error={error?.field === "utr" ? error.msg : undefined}>
          <Input inputMode="text" autoCapitalize="characters" maxLength={40} placeholder={t("utrPlaceholder")} value={utr} onChange={(e) => { setUtr(e.target.value); setError(null); }} />
        </FormField>
        <FormField label={t("paidOn")} error={error?.field === "date" ? error.msg : undefined}>
          <Input type="date" max={today} value={paidOn} onChange={(e) => { setPaidOn(e.target.value); setError(null); }} />
        </FormField>
        <FormField label={t("noteOptional")}>
          <Input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("claimNotePlaceholder")} />
        </FormField>
      </div>
    </BottomSheet>
  );
}

/** The customer's recent claims with this vendor and what happened to each. */
export function MyClaimsList({ claims }: { claims: MyClaim[] }) {
  const { t } = useTranslation("customer");
  if (!claims.length) return null;
  return (
    <section className="flex flex-col gap-2 rounded-[16px] border border-border bg-surface p-4" aria-label={t("yourPayments")}>
      <h2 className="text-row font-bold">{t("yourRecentPayments")}</h2>
      <ul className="flex flex-col divide-y divide-border">
        {claims.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-body font-semibold" data-num>{formatPaise(c.status === "confirmed" && c.confirmedPaise ? c.confirmedPaise : c.amountPaise)}</p>
              <p className="text-meta break-words text-muted-foreground">
                {[
                  t("claimPaid", { date: format(parseISO(c.paidOn), "d MMM") }),
                  c.utr ? t("utrShort", { utr: c.utr }) : "",
                  t("claimSentAt", { when: format(claimTime(c), "d MMM, h:mm a") }),
                  c.status === "confirmed" && c.confirmedPaise && c.confirmedPaise !== c.amountPaise ? t("youSaid", { amount: formatPaise(c.amountPaise) }) : "",
                  c.status === "rejected" && c.rejectReason ? c.rejectReason : "",
                ].filter(Boolean).join(" · ")}
              </p>
            </div>
            <StatusChip status={c.status === "claimed" ? "claimed" : c.status === "confirmed" ? "confirmed" : "rejected"}>
              {c.status === "claimed" ? t("waitingChip") : undefined}
            </StatusChip>
          </li>
        ))}
      </ul>
    </section>
  );
}
