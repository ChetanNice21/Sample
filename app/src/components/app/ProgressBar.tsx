/** A 5 px progress track (DS: radius 9, surface2 track, primary fill). `value` 0..1. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-[5px] w-full overflow-hidden rounded-[9px] bg-surface2">
      <div className="h-full rounded-[9px] bg-primary transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}
