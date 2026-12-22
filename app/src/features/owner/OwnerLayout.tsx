import { dayKey, DEFAULT_TZ, monthKey, type Area, type Item } from "@doordelee/shared";
import { collection, doc, getDoc, getDocs, type Timestamp } from "firebase/firestore";
import { BarChart3, ListChecks, Megaphone, Receipt, Settings, Users, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BrandLockup } from "@/components/app/BrandLockup";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { DemoBanner } from "@/components/app/DemoBanner";
import { EmptyState } from "@/components/app/EmptyState";
import { OfflineBanner } from "@/components/app/OfflineBanner";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { db } from "@/lib/firebase";
import { AutoBackup } from "@/features/backup/AutoBackup";
import { ensureDuesCache } from "@/features/billing/ledger";
import { deleteDemoBusiness } from "@/features/setup/data";
import { cn } from "@/lib/utils";
import { OwnerContext, type OwnerBase } from "./owner-context";

const TABS: { to: string; label: "tabToday" | "tabCustomers" | "tabBilling" | "tabOffers" | "tabDashboard" | "tabSettings"; icon: LucideIcon; desktopOnly?: boolean }[] = [
  { to: "today", label: "tabToday", icon: ListChecks },
  { to: "customers", label: "tabCustomers", icon: Users },
  { to: "billing", label: "tabBilling", icon: Receipt },
  { to: "offers", label: "tabOffers", icon: Megaphone },
  { to: "dashboard", label: "tabDashboard", icon: BarChart3, desktopOnly: true },
  { to: "settings", label: "tabSettings", icon: Settings },
];

/** Businesses whose dues cache is being filled in this session (so a refresh does not start it twice). */
const filling = new Set<string>();

async function loadBase(bid: string): Promise<OwnerBase | null> {
  const biz = await getDoc(doc(db, "businesses", bid));
  if (!biz.exists()) return null;
  // One-time fill of the per-customer dues cache from the ledger (businesses from before Phase 2 Step 2).
  if (biz.get("duesCacheV") !== 1 && !filling.has(bid)) {
    filling.add(bid);
    void ensureDuesCache(bid).catch((e) => {
      filling.delete(bid);
      console.error("dues cache", e);
    });
  }
  const [areas, items] = await Promise.all([
    getDocs(collection(db, "businesses", bid, "areas")),
    getDocs(collection(db, "businesses", bid, "items")),
  ]);
  return {
    bid,
    name: biz.get("name") ?? "",
    demo: biz.get("demo") === true,
    setupDone: biz.get("setupDone") === true,
    setupStep: biz.get("setupStep") ?? 1,
    staffInvites: biz.get("staffInvites") ?? [],
    tz: biz.get("tz") ?? "Asia/Kolkata",
    upiId: biz.get("upiId") ?? "",
    lang: biz.get("lang") === "hi" || biz.get("lang") === "mr" ? biz.get("lang") : "en",
    delivery: biz.get("delivery") ?? null,
    closedThrough: biz.get("closedThrough") ?? null,
    backup: {
      lastAt: (biz.get("lastBackupAt") as Timestamp | null)?.toDate?.() ?? null,
      lastId: biz.get("lastBackupId") ?? null,
      lastFileId: biz.get("lastBackupFileId") ?? null,
      lastReads: biz.get("lastBackupReads") ?? null,
      onOpen: biz.get("backupOnOpen") !== false,
    },
    firstMonth: monthKey(dayKey((biz.get("createdAt") as Timestamp | null)?.toDate?.() ?? new Date(), biz.get("tz") ?? DEFAULT_TZ)),
    areas: areas.docs.map((a) => ({ id: a.id, ...(a.data() as Area) })).sort((a, b) => a.routeOrder - b.routeOrder),
    items: items.docs.map((i) => ({ id: i.id, ...(i.data() as Item) })),
  };
}

/** Owner shell: bottom tabs on phones, left sidebar on desktop, plus the sample-data and unfinished-setup banners. */
export default function OwnerLayout() {
  const { t } = useTranslation("owner");
  const { bid = "" } = useParams();
  const desktop = useIsDesktop();
  const navigate = useNavigate();
  const [base, setBase] = useState<OwnerBase | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const refresh = useCallback(() => void loadBase(bid).then(setBase), [bid]);
  useEffect(() => {
    let live = true;
    loadBase(bid)
      .then((b) => live && setBase(b))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [bid, tries]);

  if (failed && !base) return <div className="p-6"><EmptyState title={t("openFailed")} body={t("openFailedBody")} action={<Button onClick={() => { setFailed(false); setTries((n) => n + 1); }}>{t("tryAgain")}</Button>} /></div>;
  if (!base) return <div className="p-6 text-muted-foreground" aria-busy>{t("loading")}</div>;

  const remove = async () => {
    setBusy(true);
    try {
      await deleteDemoBusiness(bid);
      toast.success(t("sampleDeleted"));
      navigate("/o/setup", { replace: true });
    } catch {
      toast.error(t("sampleDeleteFailed"));
      setBusy(false);
    }
  };

  const tabs = TABS.filter((tab) => desktop || !tab.desktopOnly);
  const banners = (
    <>
      <AutoBackup base={base} refresh={refresh} />
      {base.demo && <DemoBanner onDelete={() => setConfirm(true)} busy={busy} />}
      {!base.setupDone && !base.demo && (
        <div className="flex items-center gap-3 rounded-[14px] border border-border bg-surface px-4 py-3">
          <p className="min-w-0 flex-1 text-label font-semibold">{t("setupNotFinished")}</p>
          <Button size="sm" onClick={() => navigate(`/o/${bid}/setup/${base.setupStep}`)}>{t("continueSetup")}</Button>
        </div>
      )}
    </>
  );

  return (
    <OwnerContext value={{ base, refresh }}>
      <div className={cn("min-h-dvh", desktop && "flex")}>
        {desktop && (
          <aside className="sticky top-0 flex h-dvh w-[260px] shrink-0 flex-col gap-6 border-r border-border bg-surface px-4 py-8">
            <BrandLockup />
            <nav aria-label={t("mainNav")} className="flex flex-col gap-1">
              {tabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={`/o/${bid}/${tab.to}`}
                  className={({ isActive }) =>
                    cn("flex min-h-12 items-center gap-3 rounded-[12px] px-3 text-body font-semibold", isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-surface2")
                  }
                >
                  <tab.icon className="size-5" aria-hidden />
                  {t(tab.label)}
                </NavLink>
              ))}
            </nav>
            <p className="mt-auto truncate px-3 text-meta text-muted-foreground">{base.name} · {t("roleOwner")}</p>
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <OfflineBanner />
          <main className={cn("mx-auto flex w-full flex-1 flex-col gap-4 px-4 pt-4", desktop ? "max-w-[1240px] px-10 pt-8 pb-10" : "max-w-[640px] pb-24")}>
            {banners}
            <Outlet />
          </main>
          {!desktop && (
            <nav aria-label={t("mainNav")} className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-background px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
              {tabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={`/o/${bid}/${tab.to}`}
                  className={({ isActive }) =>
                    cn("flex flex-1 flex-col items-center gap-1 rounded-[14px] py-2 text-center text-meta font-semibold", isActive ? "bg-primary-soft text-primary" : "text-muted-foreground")
                  }
                >
                  <tab.icon className="size-5" aria-hidden />
                  {t(tab.label)}
                </NavLink>
              ))}
            </nav>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("deleteSampleTitle")}
        body={t("deleteSampleBody")}
        confirmLabel={t("deleteSample")}
        destructive
        onConfirm={() => void remove()}
      />
    </OwnerContext>
  );
}
