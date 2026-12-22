import { Bell } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { VendorSwitcher } from "@/components/app/VendorSwitcher";
import { useCustomer } from "./context";

/** Page title with a greeting, then the vendor switcher. Used by Home, Calendar and Bills. `top` sits above the switcher (Home's All vendors strip). */
export function CustomerPage({ title, greeting = true, bell, top, switcher = true, children }: { title: string; greeting?: boolean; bell?: boolean; top?: ReactNode; switcher?: boolean; children: ReactNode }) {
  const { t } = useTranslation("customer");
  const { name, vendors, vendor, setVendor, offers, seenAt } = useCustomer();
  const unread = bell ? offers.filter((o) => o.bid === vendor.bid && o.startsAt.getTime() > (seenAt[vendor.bid] ?? 0)).length : 0;
  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          {greeting && <p className="text-label font-semibold text-muted-foreground">{t("hello", { name })}</p>}
          <h1 className="font-display text-heading">{title}</h1>
        </div>
        {bell && (
          <Link to={`/c/notifications?v=${vendor.bid}`} aria-label={unread ? t("notificationsNew", { count: unread }) : t("notifications")} className="relative grid size-11 place-items-center rounded-full hover:bg-surface2">
            <Bell className="size-6" aria-hidden />
            {unread > 0 && <span data-num className="absolute top-0.5 right-0.5 grid min-w-5 place-items-center rounded-full bg-danger-solid px-1 text-meta font-bold text-on-danger">{unread}</span>}
          </Link>
        )}
      </header>
      {top}
      {switcher && <VendorSwitcher vendors={vendors} value={vendor.bid} onChange={setVendor} />}
      {children}
    </>
  );
}
