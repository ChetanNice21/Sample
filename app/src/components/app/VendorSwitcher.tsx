import { useTranslation } from "react-i18next";
import type React from "react";
import { cn } from "@/lib/utils";
import { vendorStyle } from "./vendor";

export type VendorChip = { bid: string; name: string; index: number };

/**
 * One chip per vendor; the selected one is filled. Everything on screen below it belongs to that vendor only.
 * Up to three share the row; with more, the row scrolls sideways so names stay readable.
 */
export function VendorSwitcher({ vendors, value, onChange, className }: { vendors: VendorChip[]; value: string; onChange: (bid: string) => void; className?: string }) {
  const { t } = useTranslation("shared");
  if (vendors.length < 2) return null;
  // Radio group keyboard pattern: one tab stop, arrow keys move between vendors.
  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = vendors[(i + step + vendors.length) % vendors.length]!;
    onChange(next.bid);
    (e.currentTarget.parentElement?.children[vendors.indexOf(next)] as HTMLElement | undefined)?.focus();
  };
  const current = vendors.some((v) => v.bid === value) ? value : vendors[0]!.bid;
  return (
    <div role="radiogroup" aria-label={t("vendorAria")} className={cn("flex gap-2", vendors.length > 3 && "-mx-1 overflow-x-auto px-1 pb-1", className)}>
      {vendors.map((v, i) => {
        const st = vendorStyle(v.index);
        const on = v.bid === value;
        return (
          <button
            key={v.bid}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={v.bid === current ? 0 : -1}
            onClick={() => onChange(v.bid)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "min-h-12 flex-1 rounded-[12px] border-2 px-3 text-label font-bold outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
              vendors.length > 3 ? "min-w-[140px] shrink-0" : "min-w-0",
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
