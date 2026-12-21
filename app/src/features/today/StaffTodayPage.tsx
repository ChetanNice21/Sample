import { OfflineBanner } from "@/components/app/OfflineBanner";
import { type Area, type NotDeliveredReason } from "@doordelee/shared";
import { format, parseISO } from "date-fns";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { Lock, Repeat } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { BrandLockup } from "@/components/app/BrandLockup";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { LoadSummaryHero } from "@/components/app/LoadSummaryHero";
import { ReasonSheet } from "@/components/app/ReasonSheet";
import { StaffDeliveryCard } from "@/components/app/StaffDeliveryCard";
import { StatusChip } from "@/components/app/StatusChip";
import { SyncIndicator } from "@/components/app/SyncIndicator";
import { undoToast } from "@/components/app/undoToast";
import { useToday } from "@/hooks/useToday";
import { useAuth } from "@/lib/auth-context";
import { auth, db } from "@/lib/firebase";
import { markDelivery } from "./data";
import { changeChip, itemsText, loadTotals, sortRows, timeOf } from "./helpers";
import { useDeliveries, useSyncState } from "./useDeliveries";

/** Staff Today (D6): only the assigned route, Delivered / Not delivered / Undo, no rates, dues or earnings. */
export default function StaffTodayPage() {
  const { bid = "" } = useParams();
  const { memberships, ready } = useAuth();
  const uid = auth.currentUser?.uid ?? "";
  const member = memberships.find((m) => m.businessId === bid && m.role === "staff");
  const areaIds = useMemo(() => member?.areaIds ?? [], [member]);
  const [areas, setAreas] = useState<(Area & { id: string })[]>([]);
  const [tz, setTz] = useState("Asia/Kolkata");
  const [bizName, setBizName] = useState(member?.businessName ?? "");
  const [reasonFor, setReasonFor] = useState<string | null>(null);

  useEffect(() => {
    void getDoc(doc(db, "businesses", bid, "public", "profile")).then((s) => {
      if (s.exists()) {
        setTz(s.get("tz") ?? "Asia/Kolkata");
        setBizName(s.get("name") ?? "");
      }
    });
    void getDocs(collection(db, "businesses", bid, "areas")).then((s) =>
      setAreas(s.docs.map((a) => ({ id: a.id, ...(a.data() as Area) })).sort((a, b) => a.routeOrder - b.routeOrder)),
    );
  }, [bid]);

  const { date } = useToday(tz);
  const { rows, ready: loaded, error } = useDeliveries(bid, date, areaIds.length ? areaIds : []);
  const sync = useSyncState(rows);

  if (!ready) return null;
  if (!member) return <Navigate to="/switch" replace />;

  const mine = areas.filter((a) => areaIds.includes(a.id));
  const done = rows.filter((r) => r.status === "delivered").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  const deliver = (id: string, name: string) => {
    markDelivery(bid, id, uid, { status: "delivered" });
    undoToast(`${name} marked delivered`, () => markDelivery(bid, id, uid, { status: "pending" }));
  };
  const reasoned = (r: NotDeliveredReason, note: string | null) => {
    const row = rows.find((x) => x.id === reasonFor);
    if (!row) return;
    markDelivery(bid, row.id, uid, { status: "notDelivered", reason: r, note });
    undoToast(`${row.customerName} marked not delivered`, () => markDelivery(bid, row.id, uid, { status: "pending" }));
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-4 pb-10">
      <OfflineBanner />
      <div role="note" className="flex items-start gap-2.5 bg-warn-bg px-4 py-3 text-label font-semibold text-warn">
        <Lock className="mt-0.5 size-5 shrink-0" aria-hidden />
        Helper view. You see only your route. No rates, dues or earnings.
      </div>
      <div className="flex flex-col gap-4 px-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-caption font-semibold text-muted-foreground">{[member.name, bizName].filter(Boolean).join(" · ")}</p>
            <h1 className="font-display text-heading">My route today</h1>
            <p className="text-caption text-muted-foreground">{format(parseISO(date), "EEEE, d MMM")}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <BrandLockup size="sm" />
            <SyncIndicator state={sync} />
          </div>
        </header>
        <LoadSummaryHero title="Load for your route" items={loadTotals(rows)} done={done} total={rows.filter((r) => r.status !== "skipped").length} pending={pending} />
        {mine.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-label font-semibold text-muted-foreground">Assigned to you</p>
            <ChipGroup label="Assigned routes">{mine.map((a) => <Chip key={a.id} selected>{a.name}</Chip>)}</ChipGroup>
          </div>
        )}
        {areaIds.length === 0 && <EmptyState title="No route yet" body="Your owner has not assigned you a route. Ask them to assign one." />}
        {error && <EmptyState title="Could not load your route" body="Check your connection. Marks you make are saved on this phone." />}
        {areaIds.length > 0 && loaded && rows.length === 0 && <EmptyState title="Nothing to deliver yet" body="Today's sheet has not been prepared. Ask the owner to open Today once." />}
        {mine.map((a) => {
          const list = sortRows(rows.filter((r) => r.areaId === a.id && r.status !== "skipped"));
          if (!list.length) return null;
          return (
            <section key={a.id} className="flex flex-col gap-3" aria-label={a.name}>
              <div>
                <h2 className="font-display text-section">{a.name}</h2>
                <p className="text-caption font-semibold text-primary">{list.filter((r) => r.status === "delivered").length} of {list.length} delivered</p>
              </div>
              {list.map((r) => {
                const chip = changeChip(r);
                const mineMark = r.markedBy === uid;
                return (
                  <StaffDeliveryCard
                    key={r.id}
                    spot={r.spot}
                    name={r.customerName}
                    items={itemsText(r)}
                    chip={chip ? <StatusChip tone="warn" className="mt-1">{chip}</StatusChip> : undefined}
                    status={r.status === "delivered" ? "delivered" : r.status === "notDelivered" ? "notDelivered" : "pending"}
                    detail={
                      r.status === "notDelivered"
                        ? `Not delivered: ${r.reason ?? ""}${r.note ? ` (${r.note})` : ""} · ${mineMark ? "You" : "Owner"} · ${timeOf(r.markedAt)}`
                        : `Delivered by ${mineMark ? "You" : "the owner"} · ${timeOf(r.markedAt)}`
                    }
                    canUndo={mineMark}
                    onDeliver={() => deliver(r.id, r.customerName)}
                    onNotDelivered={() => setReasonFor(r.id)}
                    onUndo={() => markDelivery(bid, r.id, uid, { status: "pending" })}
                  />
                );
              })}
            </section>
          );
        })}
        <Link to="/switch" className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-border font-bold">
          <Repeat className="size-5" aria-hidden /> Switch role / business
        </Link>
      </div>
      <ReasonSheet open={!!reasonFor} onOpenChange={(o) => !o && setReasonFor(null)} onConfirm={reasoned} />
    </div>
  );
}
