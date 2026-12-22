import { useTranslation } from "react-i18next";
import logoMark from "@/assets/brand/logo-mark.svg";
import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";

/** Logo mark plus two-tone wordmark, optionally with the tagline. Reads config/brand + assets/brand only. */
export function BrandLockup({
  size = "md",
  tagline,
  onDark,
  className,
}: {
  size?: "sm" | "md" | "lg";
  tagline?: boolean;
  onDark?: boolean;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const tag = brand.taglines[i18n.language as keyof typeof brand.taglines] ?? brand.tagline;
  const s = { sm: ["size-6", "text-row"], md: ["size-8", "text-section"], lg: ["size-14", "text-display"] }[size];
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <img src={logoMark} alt="" className={cn(s[0], "shrink-0 rounded-[22%]")} />
      <span className="flex flex-col">
        <span className={cn("font-display leading-none", s[1])} aria-label={brand.name}>
          <span className={onDark ? "text-on-hero" : "text-foreground"}>{brand.wordmark[0]}</span>
          <span className={onDark ? "text-on-hero" : "text-primary"}>{brand.wordmark[1]}</span>
        </span>
        {tagline && (
          <span className={cn("mt-1 text-caption font-semibold", onDark ? "text-on-hero" : "text-muted-foreground")}>
            {tag}
          </span>
        )}
      </span>
    </span>
  );
}
