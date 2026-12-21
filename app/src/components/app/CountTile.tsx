/** A small tinted tile with a big number and a caption (backup preview counts). */
export function CountTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[12px] bg-surface2 px-3 py-2.5">
      <span data-num className="text-section font-bold tabular-nums">{value.toLocaleString("en-IN")}</span>
      <span className="text-meta text-muted-foreground">{label}</span>
    </div>
  );
}
