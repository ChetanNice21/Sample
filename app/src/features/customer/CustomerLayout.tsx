import { CalendarDays, House, Megaphone, Receipt, User, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, NavLink, Outlet, useSearchParams } from "react-router";
import { OfflineBanner } from "@/components/app/OfflineBanner";
import { BrandLockup } from "@/components/app/BrandLockup";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { CustomerContext, type CustomerState } from "./context";
import { useVendors } from "./data";
import { useCustomerOffers, useMuted, useNotificationsSeen } from "./offers";

const TABS: { to: "home" | "calendar" | "bills" | "offers" | "profile"; icon: LucideIcon; desktopOnly?: boolean }[] = [
  { to: "home", icon: House },
  { to: "calendar", icon: CalendarDays },
  { to: "bills", icon: Receipt },
  { to: "offers", icon: Megaphone, desktopOnly: true },
  { to: "profile", icon: User },
];

/** Customer shell: bottom tabs on phones, left sidebar on desktop (CHO_d). Offers sit in the desktop nav; on phones they come from the Home carousel (CHO_m). */
export default function CustomerLayout() {
  const { t } = useTranslation("customer");
  const { user, links, ready, profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    const wake = () => setNow(new Date());
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  const uid = user?.uid ?? "";
  const vendors = useVendors(links, uid);
  const { muted, setMuted } = useMuted(uid);
  const { seenAt, markSeen } = useNotificationsSeen(uid);
  const offers = useCustomerOffers(vendors, uid, now, muted);
  const picked = params.get("v");
  const setVendor = useCallback(
    (bid: string) => setParams((p) => { const n = new URLSearchParams(p); n.set("v", bid); return n; }, { replace: true }),
    [setParams],
  );

  if (!ready) return <div className="p-6 text-muted-foreground" aria-busy>{t("loading")}</div>;
  if (!vendors.length) return <Navigate to="/join" replace />;
  const vendor = vendors.find((v) => v.bid === picked) ?? vendors[0]!;
  const name = profile?.displayName ?? user?.displayName ?? t("greetingFallback");
  return <CustomerFrame state={{ uid, name, vendors, vendor, setVendor, now, offers, muted, setMuted, seenAt, markSeen }} />;
}

/** The shell around the customer pages. Separate from the data hooks so it can be rendered with sample data. */
export function CustomerFrame({ state }: { state: CustomerState }) {
  const { t } = useTranslation("customer");
  const desktop = useIsDesktop();
  const { name, vendor } = state;
  const tabLabel = { home: t("tabHome"), calendar: t("tabCalendar"), bills: t("tabBills"), offers: t("tabOffers"), profile: t("tabProfile") };
  const qs = `?v=${vendor.bid}`;

  return (
    <CustomerContext value={state}>
      <div className={cn("min-h-dvh", desktop && "flex")}>
        {desktop && (
          <aside className="sticky top-0 flex h-dvh w-[248px] shrink-0 flex-col gap-6 border-r border-border bg-surface px-4 py-8">
            <BrandLockup />
            <nav aria-label={t("navMain")} className="flex flex-col gap-1">
              {TABS.map((tab) => (
                <NavLink key={tab.to} to={`/c/${tab.to}${qs}`} className={({ isActive }) => cn("flex h-12 items-center gap-3 rounded-[12px] px-3 text-body font-semibold", isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-surface2")}>
                  <tab.icon className="size-5" aria-hidden />
                  {tabLabel[tab.to]}
                </NavLink>
              ))}
            </nav>
            <p className="mt-auto text-caption text-muted-foreground">{t("sidebarRole", { name })}</p>
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <OfflineBanner />
        <main className={cn("mx-auto flex w-full min-w-0 flex-1 flex-col gap-4 px-4 pt-4", desktop ? "max-w-[1240px] px-10 pt-10 pb-10" : "max-w-[640px] pb-24")}>
          <Outlet />
        </main>
        </div>
        {!desktop && (
          <nav aria-label={t("navMain")} className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-background px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
            {TABS.filter((tab) => !tab.desktopOnly).map((tab) => (
              <NavLink key={tab.to} to={`/c/${tab.to}${qs}`} className={({ isActive }) => cn("flex flex-1 flex-col items-center gap-1 rounded-[14px] py-2 text-meta font-semibold", isActive ? "bg-primary-soft text-primary" : "text-muted-foreground")}>
                <tab.icon className="size-5" aria-hidden />
                {tabLabel[tab.to]}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </CustomerContext>
  );
}
