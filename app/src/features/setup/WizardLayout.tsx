import { Check, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BrandLockup } from "@/components/app/BrandLockup";
import { WizardProgress } from "@/components/app/WizardProgress";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

const STEP_NAMES = ["stepBusiness", "stepItems", "stepAreas", "stepDelivery", "stepCustomers", "stepStaff", "stepReview"] as const;
const NEXT_LABEL = ["nextItems", "nextAreas", "nextDelivery", "nextCustomers", "nextStaff", "nextReview"] as const;
const TOTAL = STEP_NAMES.length;

/** One wizard screen: progress, title, body and Back / Next. Phone = single column with a pinned footer; desktop = left stepper. */
export function WizardLayout({
  step,
  title,
  description,
  onBack,
  onNext,
  onSkip,
  onSkipAll,
  onGo,
  canJump,
  busy,
  children,
}: {
  step: number;
  title: string;
  description: string;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onGo: (step: number) => void;
  /** Steps can be jumped to once the business exists. */
  canJump: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation(["setup", "common"]);
  const desktop = useIsDesktop();
  const last = step === TOTAL;
  const nextText = last ? t("openDashboard") : t("nextStep", { name: t(NEXT_LABEL[step - 1]!) });

  const buttons = (
    <>
      {!last && (
        <Button variant="outline" size="lg" onClick={onBack} className={desktop ? "px-8" : "min-w-[116px]"}>
          {t("common:back")}
        </Button>
      )}
      <Button size="lg" onClick={onNext} disabled={busy} className={cn(!desktop && "flex-1")}>
        {nextText}
        {!last && <ChevronRight aria-hidden />}
      </Button>
    </>
  );

  if (desktop) {
    return (
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 flex h-dvh w-[300px] shrink-0 flex-col border-r border-border bg-surface px-6 py-8">
          <BrandLockup />
          <nav aria-label={t("setupSteps")} className="mt-8 flex flex-1 flex-col gap-1">
            {STEP_NAMES.map((name, i) => {
              const n = i + 1;
              const state = n < step ? "done" : n === step ? "current" : "todo";
              return (
                <button
                  key={name}
                  type="button"
                  disabled={!canJump && n !== step}
                  onClick={() => onGo(n)}
                  aria-current={state === "current" ? "step" : undefined}
                  className="flex min-h-[46px] items-center gap-3 rounded-[10px] text-left text-body outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-default"
                >
                  <span
                    className={cn(
                      "grid size-[30px] place-items-center rounded-full text-label font-bold",
                      state === "done" && "bg-success-bg text-success",
                      state === "current" && "bg-primary text-primary-foreground",
                      state === "todo" && "bg-surface2 text-muted-foreground",
                    )}
                  >
                    {state === "done" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : n}
                  </span>
                  <span className={cn(state === "current" ? "font-bold" : "text-muted-foreground")}>{t(name)}</span>
                </button>
              );
            })}
          </nav>
          <button type="button" onClick={onSkipAll} className="self-start text-label font-bold text-primary underline underline-offset-2">
            {t("skipSetup")}
          </button>
        </aside>
        <main className="flex-1 px-14 py-10">
          <div className="flex max-w-[900px] flex-col gap-6">
            <WizardProgress step={step} total={TOTAL} showSkip={false} />
            <header className="flex flex-col gap-2">
              <h1 className="font-display text-display">{title}</h1>
              <p className="text-body text-muted-foreground">{description}</p>
            </header>
            {children}
            <div className="mt-2 flex gap-3">{buttons}</div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <div className="flex flex-1 flex-col gap-5 px-5 pt-6 pb-8">
        <WizardProgress step={step} total={TOTAL} onSkip={onSkip} />
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-heading">{title}</h1>
          <p className="text-body text-muted-foreground">{description}</p>
        </header>
        {children}
      </div>
      <div className="sticky bottom-0 flex gap-3 border-t border-border bg-background px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">{buttons}</div>
    </div>
  );
}

/** White card used for each group on a wizard step. */
export function StepCard({ title, hint, children, dashed, className }: { title?: string; hint?: string; children: ReactNode; dashed?: boolean; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-[14px] bg-surface p-4", dashed ? "border-2 border-dashed border-primary" : "border border-border", className)}>
      {title && (
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-group">{title}</h2>
          {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
