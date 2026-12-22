import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { BottomSheet } from "@/components/app/BottomSheet";
import { FormField } from "@/components/app/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authErrorKind, errorCode, forgotSchema, logAuthError, RESEND_COOLDOWN_S, type AuthErrorKind } from "@/lib/email-auth";
import { AuthErrorNote } from "./AuthErrorNote";

type Values = { email: string };

/**
 * Sends the reset email. The confirmation is the same whether or not the account exists: only network, rate-limit and
 * bad-format problems are shown (none of them reveals anything about the account).
 */
export function ForgotPasswordSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation("auth");
  const [sent, setSent] = useState(false);
  const [kind, setKind] = useState<AuthErrorKind>();
  const [wait, setWait] = useState(0);
  const form = useForm<Values>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const submit = form.handleSubmit(async (v) => {
    setKind(undefined);
    try {
      const { sendReset } = await import("@/lib/auth-actions");
      await sendReset(v.email);
    } catch (e) {
      const code = errorCode(e);
      logAuthError(code);
      const k = authErrorKind(code);
      // Unknown-account style errors must look like success.
      if (k === "tooMany" || k === "offline" || k === "generic") {
        setKind(k);
        return;
      }
    }
    setSent(true);
    setWait(RESEND_COOLDOWN_S);
  });

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setSent(false);
      }}
      title={t("forgotTitle")}
      description={sent ? undefined : t("forgotBody")}
    >
      <div className="flex flex-col gap-4 px-4 pb-6 sm:px-0">
        {sent && (
          <p role="status" className="flex items-start gap-2 rounded-[10px] bg-success-bg p-3 text-body text-success">
            <MailCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t("forgotSent")}
          </p>
        )}
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <FormField label={t("email")} error={errors.email?.message ? t(errors.email.message as "emailInvalid") : undefined}>
            <Input {...form.register("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder={t("emailPh")} />
          </FormField>
          {kind && <AuthErrorNote kind={kind} />}
          <Button type="submit" size="lg" block disabled={isSubmitting || wait > 0}>
            {sent ? (wait > 0 ? t("resendIn", { s: wait }) : t("forgotAgain")) : t("forgotSend")}
          </Button>
        </form>
      </div>
    </BottomSheet>
  );
}
