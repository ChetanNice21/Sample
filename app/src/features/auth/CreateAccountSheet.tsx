import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { BottomSheet } from "@/components/app/BottomSheet";
import { FormField } from "@/components/app/FormField";
import { PasswordField } from "@/components/app/PasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authErrorKind, errorCode, logAuthError, MIN_PASSWORD, signUpSchema, type AuthErrorKind, type SignUpValues } from "@/lib/email-auth";
import { AuthErrorNote } from "./AuthErrorNote";

/** Create account: email, password (min 8), confirm. On success the verification email is sent and the app gate shows "Check your email". */
export function CreateAccountSheet({
  open,
  onOpenChange,
  onGoogle,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onGoogle: () => void;
  /** Welcome saves the chosen role here, because the gate replaces the page until the email is verified. */
  onCreated: () => void;
}) {
  const { t } = useTranslation("auth");
  const [kind, setKind] = useState<AuthErrorKind>();
  const form = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema), defaultValues: { email: "", password: "", confirm: "" } });
  const { errors, isSubmitting } = form.formState;
  const msg = (m?: string) => (m ? t(m as "emailInvalid", { min: MIN_PASSWORD }) : undefined);

  const submit = form.handleSubmit(async (v) => {
    setKind(undefined);
    try {
      const { signUpWithEmail } = await import("@/lib/auth-actions");
      onCreated();
      await signUpWithEmail(v.email, v.password);
      onOpenChange(false);
    } catch (e) {
      const code = errorCode(e);
      logAuthError(code);
      setKind(authErrorKind(code));
    }
  });

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("createTitle")} description={t("createBody", { min: MIN_PASSWORD })}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-4 pb-6 sm:px-0">
        <FormField label={t("email")} error={msg(errors.email?.message)}>
          <Input {...form.register("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder={t("emailPh")} />
        </FormField>
        <FormField label={t("password")} hint={t("passwordHint", { min: MIN_PASSWORD })} error={msg(errors.password?.message)}>
          <PasswordField {...form.register("password")} autoComplete="new-password" />
        </FormField>
        <FormField label={t("confirm")} error={msg(errors.confirm?.message)}>
          <PasswordField {...form.register("confirm")} autoComplete="new-password" />
        </FormField>
        {kind && (
          <AuthErrorNote
            kind={kind}
            onGoogle={() => {
              onOpenChange(false);
              onGoogle();
            }}
          />
        )}
        <Button type="submit" size="lg" block disabled={isSubmitting}>
          {t("createSubmit")}
        </Button>
      </form>
    </BottomSheet>
  );
}
