import type { Role } from "@doordelee/shared";
import { House, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AuthButtons } from "@/components/app/AuthButtons";
import { BrandLockup } from "@/components/app/BrandLockup";
import { LanguageChips } from "@/components/app/LanguageChips";
import { ChoiceCard } from "@/components/app/ChoiceCard";
import { LazyPhoneSignInSheet as PhoneSignInSheet } from "@/components/app/LazyPhoneSignInSheet";
import { CreateAccountSheet } from "./CreateAccountSheet";
import { EmailSignIn } from "./EmailSignIn";
import { ForgotPasswordSheet } from "./ForgotPasswordSheet";
import { features } from "@/config/features";
import { LINK_NEEDED } from "@/lib/email-auth";
import { PublicPage } from "@/components/app/PublicPage";
import { Button } from "@/components/ui/button";
import { homePath } from "@/lib/home-path";
import { useAuth } from "@/lib/auth-context";

type Choice = Extract<Role, "owner" | "customer">;

const PENDING_ROLE = "dd-pending-role";

/** Welcome: pick "I deliver" (owner) or "I receive" (customer), then sign in. */
export default function WelcomePage() {
  const { t } = useTranslation(["auth", "common"]);
  const { user, profile, memberships, links, ready } = useAuth();
  const navigate = useNavigate();
  // The role survives the "Check your email" screen, which replaces this page until the email is verified.
  const [role, setRole] = useState<Choice>(() => (sessionStorage.getItem(PENDING_ROLE) === "customer" ? "customer" : "owner"));
  const [chosen, setChosen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  // After signing in from this page, remember the choice and go home.
  useEffect(() => {
    if (!user || !ready || !chosen) return;
    sessionStorage.removeItem(PENDING_ROLE);
    void import("@/lib/auth-actions").then(({ rememberRole }) => rememberRole(user.uid, role));
    navigate(homePath(role, memberships, links), { replace: true });
  }, [user, ready, chosen, role, memberships, links, navigate]);

  if (user && ready && profile?.lastRole && !chosen) {
    return <Navigate to={homePath(profile.lastRole, memberships, links, profile.lastBusinessId)} replace />;
  }

  const google = async () => {
    setChosen(true);
    setBusy(true);
    try {
      // Loaded on demand (already in memory by now: lib/auth.tsx fetches Auth right after the first paint).
      const { signInWithGoogle } = await import("@/lib/auth-actions");
      await signInWithGoogle();
    } catch (e) {
      setChosen(false);
      const code = (e as { code?: string } | null)?.code;
      // Same email already has a password account: sign in with it below and Google gets linked (lib/auth-actions.ts).
      if (code === LINK_NEEDED) toast.info(t("linkGoogle"), { duration: 10_000 });
      else if (code !== "auth/popup-closed-by-user") toast.error(t("common:signInFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicPage
      actions={
        user ? (
          <Button size="lg" block onClick={() => setChosen(true)} disabled={!ready}>
            {t("common:continue")}
          </Button>
        ) : (
          <>
            <AuthButtons
              busy={busy}
              onGoogle={google}
              onPhone={() => {
                setChosen(true);
                setPhoneOpen(true);
              }}
            />
            <div className="flex items-center gap-3 text-caption text-muted-foreground" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              {t("common:or")}
              <span className="h-px flex-1 bg-border" />
            </div>
            <EmailSignIn
              disabled={busy}
              onGoogle={google}
              onForgot={() => setForgotOpen(true)}
              onCreate={() => setCreateOpen(true)}
              onStart={() => setChosen(true)}
              onFail={() => setChosen(false)}
            />
          </>
        )
      }
    >
      <BrandLockup size="lg" tagline className="[&_img]:size-14 [&_span.font-display]:text-[34px]" />
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[40px] leading-[1.15]">{t("headline")}</h1>
        <p className="text-body text-muted-foreground">
          {t("body")}
        </p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label font-semibold text-muted-foreground">{t("joiningAs")}</legend>
        <div className="grid grid-cols-2 gap-3">
          <ChoiceCard name="role" icon={ListChecks} title={t("deliver")} body={t("deliverBody")} selected={role === "owner"} onSelect={() => setRole("owner")} />
          <ChoiceCard name="role" icon={House} title={t("receive")} body={t("receiveBody")} selected={role === "customer"} onSelect={() => setRole("customer")} />
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-muted-foreground">{t("common:language")}</span>
        <LanguageChips />
      </div>
      <CreateAccountSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        onGoogle={google}
        onCreated={() => {
          sessionStorage.setItem(PENDING_ROLE, role);
          setChosen(true);
        }}
      />
      <ForgotPasswordSheet open={forgotOpen} onOpenChange={setForgotOpen} />
      {features.phoneAuth && (
      <PhoneSignInSheet
        open={phoneOpen}
        onOpenChange={(o) => {
          setPhoneOpen(o);
          if (!o && !user) setChosen(false);
        }}
      />
      )}
    </PublicPage>
  );
}
