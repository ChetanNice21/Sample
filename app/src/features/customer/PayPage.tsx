import { amountToPay, isAndroid, monthKey, parseRupees, pendingClaimsPaise, today, formatPaise } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { EmptyState } from "@/components/app/EmptyState";
import { IHavePaid, UpiPayPanel } from "@/components/app/QRPayCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { ClaimSheet, MyClaimsList } from "./ClaimSheet";
import { useCustomer } from "./context";
import { useMyClaims, useMyDues } from "./pay";

/**
 * Pay one vendor (C7 iPhone, PQ_d computer, PA_m Android): dues from the customer's own record, minus claims still
 * waiting, paid in the customer's own UPI app. "I have paid" sends a claim; the vendor confirms it into the ledger.
 */
export default function PayPage() {
  const { t } = useTranslation("customer");
  const { uid, name, vendor: v, now } = useCustomer();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const dues = useMyDues(v);
  const claims = useMyClaims(v.bid, uid);
  const [custom, setCustom] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const android = typeof navigator !== "undefined" && isAndroid(navigator.userAgent);

  const pending = pendingClaimsPaise(claims);
  const due = amountToPay(dues.duePaise, pending);
  const customPaise = custom == null ? null : parseRupees(custom);
  const pay = customPaise ?? due;
  const upiId = v.profile?.upiId ?? null;

  const head = (
    <header className="flex items-center gap-3">
      {!desktop && <Button size="icon-sm" variant="ghost" aria-label={t("back")} onClick={() => navigate(`/c/bills?v=${v.bid}`)}><ArrowLeft /></Button>}
      <div className="min-w-0">
        <h1 className="font-display text-heading">{t("payTitle", { name: v.name })}</h1>
        <p className="text-caption text-muted-foreground">{t(android ? "paySubAndroid" : "paySubOther")}</p>
      </div>
    </header>
  );
  if (dues.error) return <>{head}<EmptyState title={t("payLoadError")} body={t("payLoadErrorBody")} action={<Button onClick={() => location.reload()}>{t("tryAgain")}</Button>} /></>;
  if (!dues.ready) return <>{head}<p className="text-muted-foreground" aria-busy>{t("loading")}</p></>;

  const amountSlot = (
    <div className="flex flex-col items-center gap-2">
      {custom == null ? (
        <AmountText paise={pay} className="font-display text-[44px] leading-none" />
      ) : (
        <Input aria-label={t("amountAria")} inputMode="decimal" autoFocus className="h-14 max-w-[200px] text-center text-h2 font-bold" value={custom} onChange={(e) => setCustom(e.target.value)} />
      )}
      {pending > 0 && <p className="text-meta text-muted-foreground">{t("waitingEarlier", { amount: formatPaise(pending), name: v.name })}</p>}
      {dues.duePaise < 0 && <p className="text-meta text-success">{t("youHaveAdvance", { amount: formatPaise(-dues.duePaise) })}</p>}
      {custom == null ? (
        <button type="button" className="flex items-center gap-1 text-meta font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setCustom(pay > 0 ? String(pay / 100) : "")}>
          <Pencil className="size-3.5" aria-hidden /> {t("payDifferent")}
        </button>
      ) : (
        <button type="button" className="text-meta font-semibold text-primary" onClick={() => setCustom(null)}>{t("payFull", { amount: formatPaise(due) })}</button>
      )}
    </div>
  );

  return (
    <>
      {head}
      <UpiPayPanel
        name={v.name}
        upiId={upiId}
        amountPaise={pay}
        note={t("billNote", { period: periodLabel(monthKey(today(undefined, now)), false) })}
        android={android}
        desktop={desktop}
        amountSlot={amountSlot}
        paid={<IHavePaid name={v.name} secondary={android} onClick={() => setSheet(true)} />}
      />
      <MyClaimsList claims={claims} />
      {sheet && (
        <ClaimSheet open={sheet} onOpenChange={setSheet} v={v} uid={uid} customerName={dues.name ?? name} suggestedPaise={pay} claims={claims} now={now} />
      )}
    </>
  );
}
