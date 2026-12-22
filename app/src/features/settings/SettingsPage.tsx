import { format } from "@/i18n/date";
import { AlertTriangle, CalendarOff, ChevronRight, CloudUpload, FileSpreadsheet, History, Tags, TrendingUp, Truck } from "lucide-react";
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
      <ul className="flex flex-col divide-y divide-border rounded-[14px] border border-border bg-surface">
        <li>
          <Link to="rates" className="flex items-center gap-3 p-4">
            <Tags className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("ratesTitle")}</span>
              <span className="block text-caption text-muted-foreground">{t("ratesBody")}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="profit" className="flex items-center gap-3 p-4">
            <TrendingUp className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("profitTitle")}</span>
              <span className="block text-caption text-muted-foreground">{t("profitBody")}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="holidays" className="flex items-center gap-3 p-4">
            <CalendarOff className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("holidaysTitle")}</span>
              <span className="block text-caption text-muted-foreground">{t("holidaysBody")}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="helpers" className="flex items-center gap-3 p-4">
            <Truck className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("helpersTitle")}</span>
              <span className="block text-caption text-muted-foreground">{t("helpersBody")}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="../history" className="flex items-center gap-3 p-4">
            <History className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("historyTitle")}</span>
              <span className="block text-caption text-muted-foreground">{t("historyBody")}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="export" className="flex items-center gap-3 p-4">
            <FileSpreadsheet className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("exportTitle")}</span>
              <span className="block text-caption text-muted-foreground">{t("exportBody")}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
        <li>
          <Link to="backup" className="flex items-center gap-3 p-4">
            <CloudUpload className="size-5 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold">{t("backupTitle")}</span>
              <span className={stale ? "flex items-center gap-1 text-caption font-semibold text-warn" : "block text-caption text-muted-foreground"}>
                {stale && <AlertTriangle className="size-4" aria-hidden />}
                {base.demo ? t("sampleNotBacked") : last}
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      </ul>
      <p className="text-caption text-muted-foreground">{t("more")}</p>
    </>
  );
}
