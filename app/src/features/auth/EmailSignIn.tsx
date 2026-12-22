import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FormField } from "@/components/app/FormField";
import { PasswordField } from "@/components/app/PasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authErrorKind, errorCode, logAuthError, signInSchema, type AuthErrorKind, type SignInValues } from "@/lib/email-auth";
import { AuthErrorNote } from "./AuthErrorNote";

/** Email + password sign-in, with "Forgot password" and "Create account" links. */
export function EmailSignIn({
  onGoogle,
  onForgot,
  onCreate,
  onStart,
  onFail,
  disabled,
}: {
  onGoogle: () => void;
  onForgot: () => void;
  onCreate: () => void;
  /** Called just before signing in / if it fails, so Welcome can remember the role choice. */
  onStart: () => void;
  onFail: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("auth");
  const [kind, setKind] = useState<AuthErrorKind>();
  const form = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;
  const msg = (m?: string) => (m ? t(m as "emailInvalid") : undefined);

  const submit = form.handleSubmit(async (v) => {
    setKind(undefined);
    onStart();
    try {
      const { signInWithEmail } = await import("@/lib/auth-actions");
      const { linkedGoogle } = await signInWithEmail(v.email, v.password);
      if (linkedGoogle) toast.success(t("linkedGoogle"));
    } catch (e) {
      const code = errorCode(e);
      logAuthError(code);
      onFail();
      setKind(authErrorKind(code));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormField label={t("email")} error={msg(errors.email?.message)}>
        <Input {...form.register("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder={t("emailPh")} />
      </FormField>
      <FormField label={t("password")} error={msg(errors.password?.message)}>
        <PasswordField {...form.register("password")} autoComplete="current-password" />
      </FormField>
      {kind && <AuthErrorNote kind={kind} onGoogle={onGoogle} />}
      <Button type="submit" size="lg" block disabled={disabled || isSubmitting}>
        {t("signIn")}
      </Button>
      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={onForgot}>
          {t("forgot")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCreate}>
          {t("createAccount")}
        </Button>
      </div>
    </form>
  );
}
