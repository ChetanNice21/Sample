import { EmptyState } from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router";
import { currentLang } from "@/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-context";
import AreasStep from "./AreasStep";
import BusinessStep from "./BusinessStep";
import CustomersStep from "./CustomersStep";
import DeliveryStep from "./DeliveryStep";
import ItemsStep from "./ItemsStep";
import ReviewStep from "./ReviewStep";
import StaffStep from "./StaffStep";
import { createBusiness, finishSetup, loadSetup, setStep, TOTAL_STEPS, type SetupData } from "./data";
import type { SetupPatch } from "./steps";
import { WizardLayout } from "./WizardLayout";

const COPY = [
  { title: "copy1Title", description: "copy1Desc" },
  { title: "copy2Title", description: "copy2Desc" },
  { title: "copy3Title", description: "copy3Desc" },
  { title: "copy4Title", description: "copy4Desc" },
  { title: "copy5Title", description: "copy5Desc" },
  { title: "copy6Title", description: "copy6Desc" },
  { title: "copy7Title", description: "copy7Desc" },
] as const;

/** A new business starts with bills in the language the vendor is using the app in. */
const blankProfile = (ownerName: string) => ({ name: "", ownerName, phone: "", whatsapp: "", upiId: "", lang: currentLang() });

/** The owner setup wizard. `/o/setup` is step 1 before the business exists; `/o/:bid/setup/:step` after. */
export default function SetupPage() {
  // A new key remounts the wizard when the business changes, so state never leaks between businesses.
  return <Wizard key={useParams().bid ?? "new"} />;
}

function Wizard() {
  const { t } = useTranslation("setup");
  const { bid, step: stepParam } = useParams();
  const step = Math.min(Math.max(Number(stepParam ?? 1) || 1, 1), TOTAL_STEPS);
  const { user, memberships } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<SetupData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">(bid ? "loading" : "ready");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const nextRef = useRef<() => boolean | Promise<boolean>>(() => true);
  const register = useCallback((fn: () => boolean | Promise<boolean>) => void (nextRef.current = fn), []);
  const path = (b: string, s: number) => `/o/${b}/setup/${s}`;

  useEffect(() => {
    if (!bid) return;
    let live = true;
    loadSetup(bid)
      .then((d) => {
        if (!live) return;
        setData(d);
        setState(d ? "ready" : "missing");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [bid, tries]);

  const patch = useCallback((p: SetupPatch) => {
    setData((d) => (d ? { ...d, ...p, business: { ...d.business, ...p.business } } : d));
  }, []);

  const userName = user?.displayName ?? "";

  if (!bid) {
    // Someone who already has a real business continues with it instead of making a second one by accident.
    const owned = memberships.find((m) => m.role === "owner" && !(m as { demo?: boolean }).demo);
    if (owned) return <Navigate to={path(owned.businessId, 1)} replace />;
  }
  if (state === "error") return <div className="mx-auto max-w-[480px] p-6"><EmptyState title={t("loadFailed")} body={t("checkConnection")} action={<Button onClick={() => { setState("loading"); setTries((n) => n + 1); }}>{t("tryAgain")}</Button>} /></div>;
  if (state === "missing") return <Navigate to="/o/setup" replace />;
  if (bid && (state === "loading" || !data)) {
    return (
      <div className="mx-auto flex max-w-[480px] flex-col gap-4 p-6" aria-busy>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const goTo = (s: number) => navigate(bid ? path(bid, s) : "/o/setup");
  const startedBid = (): string => createBusiness(blankProfile(userName));

  const advance = () => {
    if (!data) return;
    setStep(data.bid, Math.max(data.business.setupStep, step + 1));
    navigate(path(data.bid, step + 1));
  };
  const onNext = async () => {
    setBusy(true);
    try {
      if (!(await nextRef.current())) return;
      if (step === TOTAL_STEPS) {
        finishSetup(data!.bid);
        navigate(`/o/${data!.bid}/today`);
      } else advance();
    } finally {
      setBusy(false);
    }
  };
  const onSkip = () => {
    if (step === TOTAL_STEPS) return onNext();
    if (!data) return navigate(path(startedBid(), 2));
    advance();
  };
  const onSkipAll = () => navigate(`/o/${data?.bid ?? startedBid()}/today`);

  const copy = COPY[step - 1]!;
  const body = (() => {
    if (step === 1)
      return (
        <BusinessStep
          key={data?.bid ?? "new"}
          data={data}
          userName={userName}
          patch={patch}
          register={register}
          onCreated={(b) => navigate(path(b, 2))}
          onSample={(b) => navigate(`/o/${b}/today`)}
        />
      );
    if (!data) return null;
    const props = { data, patch, go: goTo, register };
    return [null, null, <ItemsStep key="2" {...props} />, <AreasStep key="3" {...props} />, <DeliveryStep key="4" {...props} />, <CustomersStep key="5" {...props} />, <StaffStep key="6" {...props} />, <ReviewStep key="7" {...props} />][step];
  })();
  if (step > 1 && !data) return <Navigate to="/o/setup" replace />;

  return (
    <WizardLayout
      step={step}
      title={t(copy.title)}
      description={t(copy.description)}
      onBack={() => (step === 1 ? navigate("/switch") : goTo(step - 1))}
      onNext={onNext}
      onSkip={onSkip}
      onSkipAll={onSkipAll}
      onGo={goTo}
      canJump={!!data}
      busy={busy}
    >
      {body}
    </WizardLayout>
  );
}
