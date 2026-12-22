import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Native select styled as the DS input (48 high, radius 10, 1.5 border). Native = best on phones. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select
        className={cn(
          "h-12 w-full appearance-none rounded-[10px] border-[1.5px] border-input bg-surface pr-10 pl-3.5 text-body text-foreground outline-none focus-visible:border-2 focus-visible:border-ring focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2 aria-invalid:border-2 aria-invalid:border-danger",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  );
}
