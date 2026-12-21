import type { Role } from "@doordelee/shared";
import { FirebaseError } from "firebase/app";
import { House, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { toast } from "sonner";
import { AuthButtons } from "@/components/app/AuthButtons";
import { BrandLockup } from "@/components/app/BrandLockup";
import { ChoiceCard } from "@/components/app/ChoiceCard";
import { PhoneSignInSheet } from "@/components/app/PhoneSignInSheet";
import { features } from "@/config/features";
import { PublicPage } from "@/components/app/PublicPage";
import { Button } from "@/components/ui/button";
import { homePath, rememberRole, signInWithGoogle } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";

type Choice = Extract<Role, "owner" | "customer">;

/** Welcome: pick "I deliver" (owner) or "I receive" (customer), then sign in. */
export default function WelcomePage() {
  const { user, profile, memberships, links, ready } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Choice>("owner");
  const [chosen, setChosen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // After signing in from this page, remember the choice and go home.
  useEffect(() => {
    if (!user || !ready || !chosen) return;
    void rememberRole(user.uid, role);
    navigate(homePath(role, memberships, links), { replace: true });
  }, [user, ready, chosen, role, memberships, links, navigate]);

  if (user && ready && profile?.lastRole && !chosen) {
    return <Navigate to={homePath(profile.lastRole, memberships, links, profile.lastBusinessId)} replace />;
  }

  const google = async () => {
    setChosen(true);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setChosen(false);
      if (!(e instanceof FirebaseError && e.code === "auth/popup-closed-by-user")) toast.error("Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicPage
      actions={
        user ? (
          <Button size="lg" block onClick={() => setChosen(true)} disabled={!ready}>
            Continue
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
        <h1 className="font-display text-[40px] leading-[1.05]">Every delivery, one tap.</h1>
        <p className="text-body text-muted-foreground">
          Milk, curd, newspapers, water cans. Track what goes out each morning and what each home owes.
        </p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label font-semibold text-muted-foreground">I am joining as</legend>
        <div className="grid grid-cols-2 gap-3">
          <ChoiceCard name="role" icon={ListChecks} title="I deliver" body="Vendor or business owner" selected={role === "owner"} onSelect={() => setRole("owner")} />
          <ChoiceCard name="role" icon={House} title="I receive" body="Household customer" selected={role === "customer"} onSelect={() => setRole("customer")} />
        </div>
      </fieldset>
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
