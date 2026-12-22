import { cn } from "@/lib/utils";

/** Sheet radio rows: 52 high, divided, 22 px ring with a 10 px primary dot. */
export function RadioList<T extends string>({
  name,
  options,
  value,
  onChange,
  className,
}: {
  name: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" className={cn("flex flex-col", className)}>
      {options.map((o) => (
        <label
          key={o.value}
          className="flex min-h-13 cursor-pointer items-center gap-3 border-b border-border text-body font-semibold last:border-b-0 has-focus-visible:outline-3 has-focus-visible:outline-ring has-focus-visible:outline-offset-2"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span className="grid size-[22px] place-items-center rounded-full border-2 border-muted-foreground peer-checked:border-primary peer-checked:[&>span]:block">
            <span className="hidden size-2.5 rounded-full bg-primary" />
          </span>
          {o.label}
        </label>
      ))}
    </div>
  );
}
