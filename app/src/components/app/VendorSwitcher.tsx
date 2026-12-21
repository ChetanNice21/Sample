import { cn } from "@/lib/utils";
import { vendorStyle } from "./vendor";

export type VendorChip = { bid: string; name: string; index: number };

/** One chip per vendor; the selected one is filled. Everything on screen below it belongs to that vendor only. */
export function VendorSwitcher({ vendors, value, onChange, className }: { vendors: VendorChip[]; value: string; onChange: (bid: string) => void; className?: string }) {
  if (vendors.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Vendor" className={cn("flex gap-2", className)}>
      {vendors.map((v) => {
        const st = vendorStyle(v.index);
        const on = v.bid === value;
        return (
          <button
            key={v.bid}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v.bid)}
            className={cn(
              "h-12 min-w-0 flex-1 truncate rounded-[12px] border-2 px-3 text-label font-bold outline-none focus-visible:outline-3 focus-visible:outline-success-bg",
              on ? st.on : cn("bg-surface", st.off),
            )}
          >
            {v.name}
          </button>
        );
      })}
    </div>
  );
}
