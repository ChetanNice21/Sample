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
  if (code === "auth/invalid-verification-code") return "That code is wrong. Check the SMS and try again.";
  if (code === "auth/too-many-requests") return "Too many tries. Please wait a little and try again.";
  if (code === "auth/network-request-failed") return "No internet. Connect and try again.";
  return "Something went wrong. Please try again.";
}

/** Phone OTP fallback: 10-digit mobile number, then the 6-digit SMS code. */
export function PhoneSignInSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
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

  const phoneError = error && !confirm ? (/^[6-9]\d{9}$/.test(phone) ? error : "Enter a 10-digit mobile number") : undefined;

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={confirm ? "Enter the code" : "Sign in with phone"}
      description={confirm ? `We sent a 6-digit code to +91 ${phone}` : "We will send you a code by SMS."}
      footer={
        <>
          <Button block size="lg" disabled={busy} onClick={confirm ? verify : send}>
            {confirm ? "Verify and continue" : "Send code"}
          </Button>
          {confirm && (
            <Button variant="ghost" block onClick={() => { setConfirm(null); setOtp(""); }}>
              Change number
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {confirm ? (
          <FormField label="SMS code" error={error}>
            <Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" />
          </FormField>
        ) : (
          <FormField label="Mobile number" error={phoneError}>
            <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" />
          </FormField>
        )}
      </div>
    </BottomSheet>
  );
}
