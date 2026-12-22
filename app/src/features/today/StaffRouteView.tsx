import { OfflineBanner } from "@/components/app/OfflineBanner";
import type { Area, NotDeliveredReason } from "@doordelee/shared";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { ListChecks, Lock, Repeat, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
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
import { markDelivery, setMarkActor, type DeliveryRow } from "./data";
import { changeChip, itemsText, loadTotals, sortRows, timeOf } from "./helpers";
import { useDeliveries, useSyncState } from "./useDeliveries";

const wingLabel = (n: string) => (/^wing\b/i.test(n) ? n : `Wing ${n}`);

/**
 * The helper's route (D6 on mobile, ST_d on desktop). Used by the helper themselves (`mode="staff"`) and by the owner
 * covering that helper's route for the day (`mode="owner"`): the same cards, so a marked day looks the same to both.
 * Shows load only (no rates, dues or earnings) and only the areas in `areaIds`, in the helper's own order.
 */
export function StaffRouteView({
  bid,
  uid,
  mode,
  actorName,
  helperName,
  bizName,
  areaIds,
  areas,
  tz,
  ownerUid,
  takeoverDate,
  banner,
  footer,
}: {
  bid: string;
  uid: string;
  mode: "staff" | "owner";
  /** Name written on the change history for marks made here. */
  actorName: string;
  helperName: string;
  bizName: string;
  areaIds: string[];
  areas: (Area & { id: string })[];
  tz: string;
  ownerUid: string | null;
  /** Helper's screen only: the day the owner covers; when it is today, marking is switched off. */
  takeoverDate?: string | null;
  /** Owner's screen only: what replaces the "Helper view" banner (with the Give back button). */
  banner?: ReactNode;
  footer?: ReactNode;
}) {
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const { date } = useToday(tz);
  const { rows, ready: loaded, error } = useDeliveries(bid, date, areaIds);
  const sync = useSyncState(rows);
  const owner = mode === "owner";

  useEffect(() => setMarkActor(actorName, owner ? "owner" : "staff"), [actorName, owner]);

  const mine = useMemo(() => areaIds.map((id) => areas.find((a) => a.id === id)).filter((a): a is Area & { id: string } => !!a), [areaIds, areas]);
  // One section per area and wing, in the helper's route order.
  const sections = useMemo(() => {
    const out: { key: string; title: string; list: DeliveryRow[] }[] = [];
    for (const a of mine) {
      const wings = a.wings.length ? [...a.wings.map((w) => w.id), null] : [null];
      for (const w of wings) {
        const list = sortRows(rows.filter((r) => r.areaId === a.id && (r.wingId ?? null) === w && r.status !== "skipped"));
        if (!list.length) continue;
        const wn = a.wings.find((x) => x.id === w)?.name;
        out.push({ key: `${a.id}|${w ?? ""}`, title: wn ? `${a.name} · ${wingLabel(wn)}` : a.name, list });
      }
    }
    return out;
  }, [mine, rows]);

  const takenOver = !owner && !!takeoverDate && takeoverDate === date;
  const readOnly = takenOver;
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
  const who = (r: DeliveryRow) => {
    if (r.markedBy === uid) return owner ? "You, the owner" : helperName || "You";
    if (ownerUid && r.markedBy === ownerUid) return "the owner";
    return owner ? helperName || "the helper" : "a colleague";
  };

  const content = (
    <div className={`flex flex-col gap-4 ${owner ? "" : "px-4 md:px-10"}`}>
      <header className={`flex items-start justify-between gap-3 ${owner ? "" : "pt-3 md:pt-8"}`}>
        <div>
          <p className="text-caption font-semibold text-muted-foreground">{[owner ? "Covering for you" : helperName, bizName].filter(Boolean).join(" · ")}</p>
          <h1 className="flex flex-wrap items-center gap-x-3 font-display text-heading">
            {owner ? `${helperName || "Helper"}'s route today` : "My route today"}
            <SyncIndicator state={sync} className="hidden rounded-full bg-success-bg px-3 py-1 md:inline-flex" />
          </h1>
          <p className="text-caption text-muted-foreground">{format(parseISO(date), "EEEE, d MMM")}</p>
        </div>
        <SyncIndicator state={sync} className="rounded-full bg-success-bg px-3 py-1 md:hidden" />
      </header>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-8">
        <LoadSummaryHero title="Load for your route" items={loadTotals(rows)} className="md:w-[546px] md:max-w-full" />
        {mine.length > 0 && (
          <div className="flex flex-col gap-2 md:pt-1">
            <p className="text-label font-semibold text-muted-foreground">{owner ? "Assigned to the helper" : "Assigned to you"}</p>
            <ChipGroup label="Assigned routes">{mine.map((a) => <Chip key={a.id} selected>{a.name}</Chip>)}</ChipGroup>
          </div>
        )}
      </div>
      {areaIds.length === 0 && <EmptyState title="No route yet" body={owner ? "This helper has no route. Assign one in Settings > Helpers and routes." : "Your owner has not assigned you a route. Ask them to assign one."} />}
      {error && <EmptyState title="Could not load your route" body="Check your connection. Marks you make are saved on this phone." />}
      {areaIds.length > 0 && loaded && rows.length === 0 && <EmptyState title="Nothing to deliver yet" body="Today's sheet has not been prepared. Ask the owner to open Today once." />}
      {sections.map(({ key, title, list }) => (
        <section key={key} className="flex flex-col gap-3" aria-label={title}>
          <div>
            <h2 className="font-display text-section">{title}</h2>
            <p className="text-caption font-semibold text-primary">{list.filter((r) => r.status === "delivered").length} of {list.length} delivered</p>
          </div>
          {list.map((r) => {
            const chip = changeChip(r);
            return (
              <StaffDeliveryCard
                key={r.id}
                spot={r.spot}
                name={r.customerName}
                items={itemsText(r)}
                chip={chip ? <StatusChip tone="warn" className="mt-1">{chip}</StatusChip> : undefined}
                status={r.status === "delivered" ? "delivered" : r.status === "notDelivered" ? "notDelivered" : "pending"}
                reason={r.status === "notDelivered" ? `Not delivered: ${r.reason ?? ""}${r.note ? ` (${r.note})` : ""}` : undefined}
                detail={`${r.status === "notDelivered" ? "Marked by" : "Delivered by"} ${who(r)} · ${timeOf(r.markedAt)}`}
                readOnly={readOnly}
                canUndo={owner || r.markedBy === uid}
                onDeliver={() => deliver(r.id, r.customerName)}
                onNotDelivered={() => setReasonFor(r.id)}
                onUndo={() => markDelivery(bid, r.id, uid, { status: "pending" })}
              />
            );
          })}
        </section>
      ))}
      {footer}
      <ReasonSheet open={!!reasonFor} onOpenChange={(o) => !o && setReasonFor(null)} onConfirm={reasoned} />
    </div>
  );

  if (owner) {
    return (
      <div className="flex flex-col gap-4 pb-10">
        {banner}
        {content}
      </div>
    );
  }
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] md:max-w-none md:flex-row md:items-stretch">
      <aside className="hidden w-[248px] shrink-0 flex-col gap-6 border-r border-border bg-surface p-4 md:flex">
        <BrandLockup />
        <nav aria-label="Helper">
          <span aria-current="page" className="flex h-12 items-center gap-3 rounded-[12px] bg-success-bg px-4 text-body font-bold text-primary">
            <ListChecks className="size-5" aria-hidden /> Today
          </span>
        </nav>
        <Link to="/switch" className="mt-auto inline-flex h-11 items-center gap-2 rounded-[12px] px-3 text-label font-semibold text-muted-foreground">
          <Repeat className="size-5" aria-hidden /> Switch role / business
        </Link>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4 pb-10">
        <OfflineBanner />
        <div role="note" className="flex items-start gap-2.5 bg-banner px-4 py-3 text-label font-semibold text-on-banner md:px-10">
          <Lock className="mt-0.5 size-5 shrink-0" aria-hidden />
          Helper view. You see only your route. No rates, dues or earnings.
        </div>
        {takenOver && (
          <div role="status" className="mx-4 flex items-start gap-2.5 rounded-[12px] bg-warn-bg px-4 py-3 text-label font-semibold text-warn md:mx-10">
            <UserCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            The owner is covering your route today. You can see it, but marking is off until they give it back.
          </div>
        )}
        {content}
        <Link to="/switch" className="mx-4 inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-border font-bold md:hidden">
          <Repeat className="size-5" aria-hidden /> Switch role / business
        </Link>
      </div>
    </div>
  );
}
