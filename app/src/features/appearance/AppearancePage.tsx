import { Check, ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SegmentedControl } from "@/components/app/SegmentedControl";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { THEMES, useAppearance, type Appearance, type Mode, type ThemeId } from "@/lib/theme";
import { cn } from "@/lib/utils";

const NAME_KEY = {
  indigo: "themeIndigo", ocean: "themeOcean", violet: "themeViolet", rose: "themeRose", amber: "themeAmber", slate: "themeSlate", green: "themeGreen",
} as const satisfies Record<ThemeId, string>;

/** Appearance: colour theme swatches, a live preview and Light / Dark / System. Per user (owner, staff and customer alike). */
export default function AppearancePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { theme, mode, setAppearance } = useAppearance();
  const choose = (next: Partial<Appearance>) => {
    setAppearance(next); // localStorage + applied at once
    if (user) {
      const a: Appearance = { theme, mode, ...next };
      void import("@/lib/user-appearance").then(({ saveUserAppearance }) => saveUserAppearance(user.uid, a)).catch(() => {});
    }
  };
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-5 px-4 pt-4 pb-[max(24px,env(safe-area-inset-bottom))] md:pt-10">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label={t("back")} onClick={() => navigate(-1)}><ChevronLeft aria-hidden /></Button>
        <h1 className="font-display text-heading">{t("appearanceTitle")}</h1>
      </header>

      <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4" aria-labelledby="ap-theme">
        <h2 id="ap-theme" className="text-body font-semibold">{t("appearanceTheme")}</h2>
        <div role="radiogroup" aria-labelledby="ap-theme" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {THEMES.map((id) => {
            const on = id === theme;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose({ theme: id })}
                className={cn("flex flex-col gap-2 rounded-[12px] border-[1.5px] p-2 text-left", on ? "border-2 border-primary" : "border-input")}
              >
                {/* Each swatch carries its own data-theme, so it shows that theme's real tokens. */}
                <span data-theme={id} className="flex h-14 items-end gap-1.5 rounded-[8px] bg-background p-2" aria-hidden>
                  <span className="h-full flex-1 rounded-[6px] bg-primary" />
                  <span className="h-2/3 flex-1 rounded-[6px] bg-primary-soft" />
                  <span className="h-1/2 flex-1 rounded-[6px] bg-chart-2" />
                </span>
                <span className="flex items-center justify-between gap-1 px-1 text-label font-semibold">
                  {t(NAME_KEY[id])}
                  {on && <Check className="size-4 text-primary" aria-hidden />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4" aria-labelledby="ap-mode">
        <h2 id="ap-mode" className="text-body font-semibold">{t("appearanceMode")}</h2>
        <SegmentedControl<Mode>
          label={t("appearanceMode")}
          value={mode}
          onChange={(m) => choose({ mode: m })}
          options={[
            { value: "light", label: t("modeLight") },
            { value: "dark", label: t("modeDark") },
            { value: "system", label: t("modeSystem") },
          ]}
        />
      </section>

      <section className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4" aria-label={t("appearancePreview")}>
        <h2 className="text-body font-semibold">{t("appearancePreview")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button><Check aria-hidden /> {t("previewButton")}</Button>
          <Button variant="outline">{t("modeLight")}</Button>
          <StatusChip tone="success">{t("previewDelivered")}</StatusChip>
          <StatusChip tone="danger">{t("previewDue")}</StatusChip>
        </div>
        <div className="h-[5px] overflow-hidden rounded-[9px] bg-surface2"><div className="h-full w-2/3 rounded-[9px] bg-primary" /></div>
        <p className="text-caption text-muted-foreground">{t("previewNote")}</p>
      </section>
      <p className="text-caption text-muted-foreground">{t("appearanceHint")}</p>
    </main>
  );
}
