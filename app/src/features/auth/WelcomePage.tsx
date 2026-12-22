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
import { features } from "@/config/features";
import { PublicPage } from "@/components/app/PublicPage";
import { Button } from "@/components/ui/button";
import { homePath } from "@/lib/home-path";
import { useAuth } from "@/lib/auth-context";

type Choice = Extract<Role, "owner" | "customer">;

/** Welcome: pick "I deliver" (owner) or "I receive" (customer), then sign in. */
export default function WelcomePage() {
  const { t } = useTranslation(["auth", "common"]);
  const { user, profile, memberships, links, ready } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Choice>("owner");
  const [chosen, setChosen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // After signing in from this page, remember the choice and go home.
  useEffect(() => {
    if (!user || !ready || !chosen) return;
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
      if ((e as { code?: string } | null)?.code !== "auth/popup-closed-by-user") toast.error(t("common:signInFailed"));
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
          <AuthButtons
            busy={busy}
            onGoogle={google}
            onPhone={() => {
              setChosen(true);
              setPhoneOpen(true);
            }}
          />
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
