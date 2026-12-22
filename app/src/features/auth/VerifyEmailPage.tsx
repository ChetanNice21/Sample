import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BrandLockup } from "@/components/app/BrandLockup";
import { PublicPage } from "@/components/app/PublicPage";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { authErrorKind, errorCode, logAuthError, RESEND_COOLDOWN_S, type AuthErrorKind } from "@/lib/email-auth";
import { AuthErrorNote } from "./AuthErrorNote";

/** "Check your email": the only screen an unverified email + password user sees (UI gate; see lib/email-auth.ts). */
export default function VerifyEmailPage({ onVerified }: { onVerified: () => void }) {
  const { t } = useTranslation("auth");
  const { user } = useAuth();
  const [wait, setWait] = useState(RESEND_COOLDOWN_S); // an email was just sent at sign-up
  const [kind, setKind] = useState<AuthErrorKind>();
  const [notYet, setNotYet] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setKind(undefined);
    setNotYet(false);
    setSentAgain(false);
    try {
      await fn();
    } catch (e) {
      const code = errorCode(e);
      logAuthError(code);
      setKind(authErrorKind(code));
    } finally {
      setBusy(false);
    }
  };

  const resend = () =>
    run(async () => {
      const { resendVerification } = await import("@/lib/auth-actions");
      await resendVerification();
      setSentAgain(true);
      setWait(RESEND_COOLDOWN_S);
    });
  const check = () =>
    run(async () => {
      const { refreshVerified } = await import("@/lib/auth-actions");
      if (await refreshVerified()) onVerified();
      else setNotYet(true);
    });
  const leave = () => void import("@/lib/auth-actions").then(({ signOut }) => signOut());

  return (
    <PublicPage
      actions={
        <>
          <Button size="lg" block onClick={check} disabled={busy}>
            {t("verified")}
          </Button>
          <Button size="lg" variant="outline" block onClick={resend} disabled={busy || wait > 0} className="bg-surface">
            {wait > 0 ? t("resendIn", { s: wait }) : t("resend")}
          </Button>
          <Button variant="ghost" block onClick={leave}>
            {t("otherEmail")}
          </Button>
        </>
      }
    >
      <BrandLockup size="lg" />
      <div className="flex flex-col gap-3">
        <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
          <Mail className="size-7" aria-hidden />
        </span>
        <h1 className="font-display text-[34px] leading-[1.15]">{t("checkTitle")}</h1>
        <p className="text-body text-muted-foreground">{t("checkBody", { email: user?.email ?? "" })}</p>
        <p className="text-caption text-muted-foreground">{t("checkSpam")}</p>
      </div>
      <div aria-live="polite" className="flex flex-col gap-3">
        {notYet && <p className="text-body text-warn">{t("notYet")}</p>}
        {sentAgain && <p className="text-body text-success">{t("sentAgain")}</p>}
        {kind && <AuthErrorNote kind={kind} />}
      </div>
    </PublicPage>
  );
}
