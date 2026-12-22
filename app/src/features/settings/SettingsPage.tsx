import { format } from "@/i18n/date";
import { AlertTriangle, CalendarOff, ChevronRight, CloudUpload, FileSpreadsheet, History, Palette, Tags, TrendingUp, Truck, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LanguageChips } from "@/components/app/LanguageChips";
import { setLanguage } from "@/i18n";
import { saveUserLang } from "@/lib/user-lang";
import { useAuth } from "@/lib/auth-context";
import { backupStale } from "@/features/backup/status";
import { useOwner } from "@/features/owner/owner-context";

/** Settings (S1, partial): only the screens built so far are listed. The rest of S1 arrives in later steps. */
export default function SettingsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { base } = useOwner();
  const stale = !base.demo && backupStale(base);
  const last = base.backup.lastAt ? t("lastBackup", { when: format(base.backup.lastAt, "d MMM, h:mm a") }) : t("noBackup");
  return (
    <>
      <header>
        <p className="text-label font-semibold text-muted-foreground">{base.name}</p>
        <h1 className="font-display text-heading">{t("settingsTitle")}</h1>
      </header>
      <section className="flex flex-col gap-2 rounded-[14px] border border-border bg-surface p-4">
        <h2 className="text-body font-semibold">{t("screenLanguage")}</h2>
        <LanguageChips
          onChange={(l) => {
            void setLanguage(l);
            if (user) void saveUserLang(user.uid, l);
          }}
        />
        <p className="text-caption text-muted-foreground">{t("languageHint")}</p>
      </section>
      <SettingsGroup>
        <SettingsRow to="/appearance" icon={Palette} title={t("appearanceTitle")} body={t("appearanceBody")} />
        <SettingsRow to="rates" icon={Tags} title={t("ratesTitle")} body={t("ratesBody")} />
        <SettingsRow to="profit" icon={TrendingUp} title={t("profitTitle")} body={t("profitBody")} />
        <SettingsRow to="holidays" icon={CalendarOff} title={t("holidaysTitle")} body={t("holidaysBody")} />
        <SettingsRow to="helpers" icon={Truck} title={t("helpersTitle")} body={t("helpersBody")} />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsRow to="../history" icon={History} title={t("historyTitle")} body={t("historyBody")} />
        <SettingsRow to="export" icon={FileSpreadsheet} title={t("exportTitle")} body={t("exportBody")} />
        <SettingsRow to="backup" icon={CloudUpload} title={t("backupTitle")} body={base.demo ? t("sampleNotBacked") : last} warn={stale} />
      </SettingsGroup>
      <p className="text-caption text-muted-foreground">{t("more")}</p>
    </>
  );
}

function SettingsGroup({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col divide-y divide-border rounded-[14px] border border-border bg-surface px-1">{children}</ul>;
}

/** One settings row: a 40 px green-tinted icon tile, title, one line of detail, chevron (S1). */
function SettingsRow({ to, icon: Icon, title, body, warn }: { to: string; icon: LucideIcon; title: string; body: string; warn?: boolean }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 px-3 py-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-primary"><Icon className="size-5" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">{title}</span>
          <span className={warn ? "flex items-center gap-1 text-caption font-semibold text-warn" : "block text-caption text-muted-foreground"}>
            {warn && <AlertTriangle className="size-4 shrink-0" aria-hidden />}
            {body}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
