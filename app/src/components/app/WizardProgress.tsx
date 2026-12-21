/** "Step 2 of 7", "Skip for now" and a 6 px progress bar. */
export function WizardProgress({
  step,
  total,
  onSkip,
  skipLabel = "Skip for now",
  showSkip = true,
}: {
  step: number;
  total: number;
  onSkip?: () => void;
  skipLabel?: string;
  showSkip?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-label font-semibold text-muted-foreground">
          Step {step} of {total}
        </span>
        {showSkip && onSkip && (
          <button type="button" onClick={onSkip} className="text-label font-bold text-primary underline underline-offset-2">
            {skipLabel}
          </button>
        )}
      </div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-label={`Step ${step} of ${total}`}
        className="h-1.5 overflow-hidden rounded-full bg-surface2"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(step / total) * 100}%` }} />
      </div>
    </div>
  );
}
