import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { FirebaseError } from "firebase/app";
import type { ConfirmationResult } from "firebase/auth";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendOtp } from "@/lib/auth-actions";
import { BottomSheet } from "./BottomSheet";
import { FormField } from "./FormField";

/** Lives in index.html so the invisible reCAPTCHA survives the sheet closing. */
const RECAPTCHA_ID = "dd-recaptcha";

function message(e: unknown): string {
  const code = e instanceof FirebaseError ? e.code : "";
  if (code === "auth/invalid-verification-code") return i18n.t("shared:auth.phoneWrongCode");
  if (code === "auth/too-many-requests") return i18n.t("shared:auth.phoneTooMany");
  if (code === "auth/network-request-failed") return i18n.t("shared:auth.phoneNoNetwork");
  return i18n.t("shared:auth.phoneGeneric");
}

/** Phone OTP fallback: 10-digit mobile number, then the 6-digit SMS code. */
export function PhoneSignInSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation("shared");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [confirm, setConfirm] = useState<ConfirmationResult | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      if (!/^[6-9]\d{9}$/.test(phone)) throw Object.assign(new Error(), { code: "phone" });
      setConfirm(await sendOtp(phone, RECAPTCHA_ID));
    }).catch(() => {});
  const verify = () =>
    run(async () => {
      await confirm!.confirm(otp);
      onOpenChange(false);
    });

  const phoneError = error && !confirm ? (/^[6-9]\d{9}$/.test(phone) ? error : t("auth.phoneInvalid")) : undefined;

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={confirm ? t("auth.phoneTitleCode") : t("auth.phoneTitle")}
      description={confirm ? t("auth.phoneSent", { phone }) : t("auth.phoneWillSend")}
      footer={
        <>
          <Button block size="lg" disabled={busy} onClick={confirm ? verify : send}>
            {confirm ? t("auth.phoneVerify") : t("auth.phoneSend")}
          </Button>
          {confirm && (
            <Button variant="ghost" block onClick={() => { setConfirm(null); setOtp(""); }}>
              {t("auth.phoneChange")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {confirm ? (
          <FormField label={t("auth.phoneCodeLabel")} error={error}>
            <Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder={t("auth.phoneCodePlaceholder")} />
          </FormField>
        ) : (
          <FormField label={t("auth.phoneNumberLabel")} error={phoneError}>
            <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" />
          </FormField>
        )}
      </div>
    </BottomSheet>
  );
}
