import { dayKey, DEFAULT_TZ, monthKey, type Area, type Item } from "@doordelee/shared";
import { collection, doc, getDoc, getDocs, type Timestamp } from "firebase/firestore";
import { BarChart3, ListChecks, Megaphone, Receipt, Settings, Users, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate, useParams } from "react-router";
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

const TABS: { to: string; label: string; icon: LucideIcon; desktopOnly?: boolean }[] = [
  { to: "today", label: "Today", icon: ListChecks },
  { to: "customers", label: "Customers", icon: Users },
  { to: "billing", label: "Billing", icon: Receipt },
  { to: "offers", label: "Offers", icon: Megaphone },
  { to: "dashboard", label: "Dashboard", icon: BarChart3, desktopOnly: true },
  { to: "settings", label: "Settings", icon: Settings },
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

  if (failed && !base) return <div className="p-6"><EmptyState title="Could not open your business" body="Check your connection and try again." action={<Button onClick={() => { setFailed(false); setTries((n) => n + 1); }}>Try again</Button>} /></div>;
  if (!base) return <div className="p-6 text-muted-foreground" aria-busy>Loading…</div>;

  const remove = async () => {
    setBusy(true);
    try {
      await deleteDemoBusiness(bid);
      toast.success("Sample data deleted");
      navigate("/o/setup", { replace: true });
    } catch {
      toast.error("Could not delete the sample data. Check your connection and try again.");
      setBusy(false);
    }
  };

  const tabs = TABS.filter((t) => desktop || !t.desktopOnly);
  const banners = (
    <>
      <AutoBackup base={base} refresh={refresh} />
      {base.demo && <DemoBanner onDelete={() => setConfirm(true)} busy={busy} />}
      {!base.setupDone && !base.demo && (
        <div className="flex items-center gap-3 rounded-[14px] border border-border bg-surface px-4 py-3">
          <p className="min-w-0 flex-1 text-label font-semibold">Your setup is not finished.</p>
          <Button size="sm" onClick={() => navigate(`/o/${bid}/setup/${base.setupStep}`)}>Continue setup</Button>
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
            <nav aria-label="Main" className="flex flex-col gap-1">
              {tabs.map((t) => (
                <NavLink
                  key={t.to}
                  to={`/o/${bid}/${t.to}`}
                  className={({ isActive }) =>
                    cn("flex h-12 items-center gap-3 rounded-[12px] px-3 text-body font-semibold", isActive ? "bg-success-bg text-primary" : "text-muted-foreground hover:bg-surface2")
                  }
                >
                  <t.icon className="size-5" aria-hidden />
                  {t.label}
                </NavLink>
              ))}
            </nav>
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <OfflineBanner />
          <main className={cn("mx-auto flex w-full flex-1 flex-col gap-4 px-4 pt-4", desktop ? "max-w-[1240px] px-10 pt-8 pb-10" : "max-w-[640px] pb-24")}>
            {banners}
            <Outlet />
          </main>
          {!desktop && (
            <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-background px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
              {tabs.map((t) => (
                <NavLink
                  key={t.to}
                  to={`/o/${bid}/${t.to}`}
                  className={({ isActive }) =>
                    cn("flex flex-1 flex-col items-center gap-1 rounded-[14px] py-2 text-meta font-semibold", isActive ? "bg-success-bg text-primary" : "text-muted-foreground")
                  }
                >
                  <t.icon className="size-5" aria-hidden />
                  {t.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete the sample data?"
        body="The sample dairy, its items, areas and customers will be removed. Your real business is not touched."
        confirmLabel="Delete sample data"
        destructive
        onConfirm={() => void remove()}
      />
    </OwnerContext>
  );
}
