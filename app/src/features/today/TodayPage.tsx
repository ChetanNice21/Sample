import { useTranslation } from "react-i18next";
import { tomorrow as tomorrowKey, type ItemCost, type Rate, type DeliveryExtra, type DeliveryLine, type NotDeliveredReason } from "@doordelee/shared";
import type { RowSelectionState } from "@tanstack/react-table";
import { parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { collection, getDocs } from "firebase/firestore";
import { BarChart3, CheckCheck, Filter, History, RefreshCw, Truck } from "lucide-react";
import { Link } from "react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BottomSheet } from "@/components/app/BottomSheet";
import { BrandLockup } from "@/components/app/BrandLockup";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { DeliveryCard } from "@/components/app/DeliveryCard";
import { EmptyState } from "@/components/app/EmptyState";
import { ExceptionSheet } from "@/components/app/ExceptionSheet";
import { LoadSummaryHero } from "@/components/app/LoadSummaryHero";
import { ReasonSheet } from "@/components/app/ReasonSheet";
import { Select } from "@/components/app/SelectField";
import { SelectionBar } from "@/components/app/SelectionBar";
import { SocietySection } from "@/components/app/SocietySection";
import { reasonLabel } from "@/components/app/status";
import { StatusChip } from "@/components/app/StatusChip";
import { SyncIndicator } from "@/components/app/SyncIndicator";
import { undoToast } from "@/components/app/undoToast";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useToday } from "@/hooks/useToday";
import { MINUTE, readCache } from "@/lib/cache";
import { auth, db } from "@/lib/firebase";
import { lastDone, markDone } from "@/lib/once";
import { loadRates } from "@/features/billing/data";
import { loadCosts } from "@/features/settings/costs";
import { buildSheet, markDelivery, markMany, saveException, setMarkActor, writeSummary, type DeliveryRow } from "./data";
import { DeliveryDetailPanel } from "./DeliveryDetailPanel";
import { DeliveryTable } from "./DeliveryTable";
import { cardStatus, changeChip, itemsText, loadTotals, sortRows, timeOf, totalQty } from "./helpers";
import { useDeliveries, useSyncState } from "./useDeliveries";

const PAGE_ROWS = 40;

/** Owner Today: loading summary, societies in route order, tap to deliver, exceptions, and the desktop table. */
export default function TodayPage() {
  const { t } = useTranslation(["today", "shared", "common"]);
  const { base } = useOwner();
  const desktop = useIsDesktop();
  const uid = auth.currentUser?.uid ?? "";
  // Marks made here are the owner's; the change history records this name.
  useEffect(() => setMarkActor(auth.currentUser?.displayName ?? "Owner", "owner"), []); // stored name: data, not translated
  const { date, minutes } = useToday(base.tz);
  const { rows, ready, error, capped } = useDeliveries(base.bid, date, null);
  const sync = useSyncState(rows);

  const [building, setBuilding] = useState(false);
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [itemId, setItemId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reasonFor, setReasonFor] = useState<string[] | null>(null);
  const [exceptionFor, setExceptionFor] = useState<string | null>(null);
  const [markAllFor, setMarkAllFor] = useState<string | null>(null);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<Record<string, number>>({});
  const built = useRef<string | null>(null);
  const builtTomorrow = useRef<string | null>(null);

  const places = useMemo(() => Object.fromEntries(base.areas.map((a) => [a.id, a.name])), [base.areas]);

  // Who marked what: member names (owner only). Cached for 10 minutes: members rarely change.
  useEffect(() => {
    void readCache
      .get(`members:${base.bid}`, 10 * MINUTE, () => getDocs(collection(db, "businesses", base.bid, "members")))
      .then((s) => setNames(Object.fromEntries(s.docs.map((d) => [d.id, d.id === uid ? t("you") : (d.get("name") as string) || t("helperName")]))))
      .catch(() => undefined);
  }, [base.bid, uid, t]);

  // Create-missing-only. Writes are not awaited, so this finishes offline too; rules reject any overwrite.
  // Today's rows from the live listener are passed in, so the build does not read the day's deliveries again.
  const rowsRef = useRef<DeliveryRow[]>([]);
  useEffect(() => {
    rowsRef.current = capped ? [] : rows;
  }, [rows, capped]);
  const build = useCallback(async (day: string) => {
    setBuilding(true);
    try {
      await buildSheet(base, day, day === date && rowsRef.current.length ? { existing: rowsRef.current } : {});
    } catch {
      /* reads failed offline with nothing cached: the sheet is built when the connection is back */
    } finally {
      setBuilding(false);
    }
  }, [base, date]);

  // Build today's sheet once per day when it has no docs (also after midnight while the app stays open).
  useEffect(() => {
    if (ready && built.current !== date && rows.length === 0) {
      built.current = date;
      void build(date);
    }
  }, [ready, rows.length, build, date]);

  // After the customer cutoff (IST), build tomorrow's sheet once, so it is on the phone overnight.
  // Once per day per device (remembered across app opens): after the cutoff, customers can no longer change it.
  const cutoff = base.delivery?.cutoffMin ?? 21 * 60;
  useEffect(() => {
    if (!ready || minutes < cutoff) return;
    const next = tomorrowKey(base.tz);
    if (builtTomorrow.current === next || lastDone(base.bid, "tomorrowBuilt") === next) return;
    builtTomorrow.current = next;
    void buildSheet(base, next, { reconcile: true })
      .then(() => markDone(base.bid, "tomorrowBuilt", next))
      .catch(() => (builtTomorrow.current = null));
  }, [ready, minutes, cutoff, base]);

  // Same-day cutoffs: today's sheet may have been built before customers finished changing their order.
  // Once the cutoff passes, bring unmarked docs in line with the final changes, once per day.
  const reconciled = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || base.delivery?.cutoffApplies !== "sameDay" || minutes < cutoff || reconciled.current === date || lastDone(base.bid, "reconciled") === date) return;
    reconciled.current = date;
    void buildSheet(base, date, { reconcile: true, ...(rowsRef.current.length ? { existing: rowsRef.current } : {}) })
      .then(() => markDone(base.bid, "reconciled", date))
      .catch(() => (reconciled.current = null));
  }, [ready, minutes, cutoff, base, date]);

  // Daily summary snapshot, rewritten from the rows (never incremented) a few seconds after changes settle.
  const [rates, setRates] = useState<Rate[] | null>(null);
  // Optional purchase costs (owner-only, a few docs, cached): they add profit figures to the summary. No costs = none.
  const [costs, setCosts] = useState<ItemCost[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadRates(base.bid).then((r) => live && setRates(r)).catch(() => undefined); // cached (billing/data)
    void loadCosts(base.bid).then((c) => live && setCosts(c)).catch(() => live && setCosts([]));
    return () => {
      live = false;
    };
  }, [base.bid]);
  // The signature includes quantities and extras, because earnings depend on them, not only on the status.
  const sig = rows.map((r) => `${r.status}${r.lines.map((l) => l.delivered ?? "").join(",")}${r.extras.length}`).join("|");
  useEffect(() => {
    // Never from a partial view: not offline, and not when the listener hit its cap. Needs the rates to price the day.
    if (!ready || !rows.length || capped || sync.kind === "offline" || !rates || !costs) return;
    // 30 s after the last change: one summary write per burst of marks, not one per tap (free-plan writes).
    const t = setTimeout(() => writeSummary(base.bid, date, rows, rates, costs), 30_000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, ready, capped, sync.kind, rates, costs]);

  const active = rows.filter((r) => r.status !== "skipped");
  const done = rows.filter((r) => r.status === "delivered").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  const filtered = useMemo(() => rows.filter((r) => (!areaId || r.areaId === areaId) && (!itemId || r.lines.some((l) => l.itemId === itemId))), [rows, areaId, itemId]);
  const visible = filter === "pending" ? filtered.filter((r) => r.status === "pending" || r.status === "skipped") : filtered;

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const place = (r: DeliveryRow) => `${places[r.areaId] ?? ""} ${r.spot}`.trim();

  // ---- actions ----
  const deliver = (r: DeliveryRow) => {
    markDelivery(base.bid, r.id, uid, { status: "delivered" });
    undoToast(t("toastDelivered", { name: r.customerName }), () => markDelivery(base.bid, r.id, uid, { status: "pending" }));
  };
  const toPending = (r: DeliveryRow) => {
    markDelivery(base.bid, r.id, uid, { status: "pending" });
    undoToast(t("toastPending", { name: r.customerName }));
  };
  const tap = (r: DeliveryRow) => (r.status === "pending" ? deliver(r) : toPending(r));
  const notDelivered = (ids: string[], reason: NotDeliveredReason, note: string | null) => {
    markMany(base.bid, ids, uid, { status: "notDelivered", reason, note });
    undoToast(ids.length === 1 ? t("toastNotDelivered", { name: byId.get(ids[0]!)?.customerName ?? "" }) : t("toastManyNotDelivered", { count: ids.length }), () => markMany(base.bid, ids, uid, { status: "pending" }));
    setSelection({});
  };
  const markAll = (aid: string) => {
    const ids = rows.filter((r) => r.areaId === aid && r.status === "pending").map((r) => r.id);
    markMany(base.bid, ids, uid, { status: "delivered" });
    undoToast(t("toastAreaDelivered", { count: ids.length, place: places[aid] ?? "" }), () => markMany(base.bid, ids, uid, { status: "pending" }));
  };
  const partial = (r: DeliveryRow, lines: DeliveryLine[], mark = true) => saveException(base.bid, r.id, uid, { lines, extras: r.extras, mark: mark ? { status: "delivered" } : undefined });
  const extra = (r: DeliveryRow, extras: DeliveryExtra[]) => saveException(base.bid, r.id, uid, { lines: r.lines, extras });

  const groups = base.areas
    .map((a) => ({ area: a, rows: sortRows(visible.filter((r) => r.areaId === a.id && r.status !== "skipped")) }))
    .filter((g) => g.rows.length || (filter === "all" && rows.some((r) => r.areaId === g.area.id)));
  const skipped = visible.filter((r) => r.status === "skipped");
  const date2 = format(parseISO(date), "EEEE, d MMM yyyy");
  const exceptionRow = exceptionFor ? byId.get(exceptionFor) : undefined;
  const activeRow = activeId ? byId.get(activeId) : undefined;
  const selected = Object.keys(selection).filter((k) => selection[k]);

  const empty =
    ready && rows.length === 0 ? (
      <EmptyState
        title={building ? t("building") : t("noDeliveries")}
        body={building ? t("buildingBody") : t("noDeliveriesBody")}
        action={!building && <Button onClick={() => void build(date)}><RefreshCw aria-hidden /> {t("buildSheet")}</Button>}
      />
    ) : null;

  const hero = (
    <LoadSummaryHero items={loadTotals(active)} done={done} total={active.length} pending={pending} route={!desktop && base.delivery?.shifts.morning.on && !base.delivery.shifts.evening.on ? t("morningRoute") : undefined} className={desktop ? undefined : "-mx-4 !rounded-t-none"} />
  );

  const filterControls = (
    <>
      <ChipGroup label={t("show")}>
        <Chip solid selected={filter === "pending"} onClick={() => setFilter("pending")}>{t("pendingChip", { count: pending })}</Chip>
        <Chip solid selected={filter === "all"} onClick={() => setFilter("all")}>{t("allChip", { count: rows.length })}</Chip>
      </ChipGroup>
    </>
  );

  if (desktop) {
    const tableRows = sortRows(visible);
    return (
      <>
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-display">{t("titleDesktop")}</h1>
            <p className="text-caption text-muted-foreground">{date2}</p>
          </div>
          <div className="flex items-center gap-3">
            <SyncIndicator state={sync} />
            <Button size="sm" variant="outline" nativeButton={false} render={<Link to={`/o/${base.bid}/settings/helpers`} />}><Truck aria-hidden /> {t("helperRoutes")}</Button>
            <Button size="sm" variant="outline" nativeButton={false} render={<Link to={`/o/${base.bid}/history`} />}><History aria-hidden /> {t("history")}</Button>
            <Button size="sm" variant="outline" onClick={() => void build(date)} disabled={building}><RefreshCw aria-hidden /> {t("refreshSheet")}</Button>
          </div>
        </header>
        {hero}
        <div className="flex flex-wrap items-center gap-2">
          {filterControls}
          <Select aria-label={t("society")} className="!h-11 !w-auto rounded-full" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">{t("societyAll")}</option>
            {base.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select aria-label={t("item")} className="!h-11 !w-auto rounded-full" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">{t("itemAll")}</option>
            {base.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </Select>
        </div>
        {error && <EmptyState title={t("couldNotLoad")} body={t("couldNotLoadBody")} />}
        {empty}
        {selected.length > 0 && (
          <SelectionBar
            count={selected.length}
            onClear={() => setSelection({})}
            onDelivered={() => {
              markMany(base.bid, selected, uid, { status: "delivered" });
              undoToast(t("toastManyDelivered", { count: selected.length }), () => markMany(base.bid, selected, uid, { status: "pending" }));
              setSelection({});
            }}
            onNotDelivered={() => setReasonFor(selected)}
          />
        )}
        {rows.length > 0 && (
          <div className="grid items-start gap-4 min-[1400px]:grid-cols-[1fr_320px]">
            <DeliveryTable rows={tableRows} places={places} names={names} selection={selection} onSelection={setSelection} activeId={activeId} onActive={setActiveId} />
            {activeRow ? (
              <DeliveryDetailPanel
                key={activeRow.id}
                bid={base.bid}
                row={activeRow}
                place={place(activeRow)}
                onPartial={(lines) => partial(activeRow, lines, false)}
                onDelivered={() => deliver(activeRow)}
                onNotDelivered={() => setReasonFor([activeRow.id])}
              />
            ) : (
              <p className="rounded-[14px] border border-dashed border-border p-6 text-center text-caption text-muted-foreground">{t("selectRow")}</p>
            )}
          </div>
        )}
        {capped && <p className="text-caption text-warn">{t("capped")}</p>}
        <ReasonSheet open={!!reasonFor} onOpenChange={(o) => !o && setReasonFor(null)} onConfirm={(r, n) => notDelivered(reasonFor!, r, n)} />
      </>
    );
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <BrandLockup size="sm" />
          <div className="flex items-center gap-2">
            <SyncIndicator state={sync} />
            <Button size="icon-sm" variant="outline" aria-label={t("changeHistory")} nativeButton={false} render={<Link to={`/o/${base.bid}/history`} />}><History /></Button>
            <Button size="icon-sm" variant="outline" aria-label={t("dashboard")} nativeButton={false} render={<Link to={`/o/${base.bid}/dashboard`} />}><BarChart3 /></Button>
          </div>
        </div>
        <h1 className="font-display text-display">{t("titleMobile")}</h1>
        <p className="text-caption text-muted-foreground">{date2}</p>
      </header>
      {hero}
      <div className="flex flex-wrap gap-2">
        {filterControls}
        <Chip onClick={() => setFiltersOpen(true)}><Filter className="size-4" aria-hidden /> {itemId || areaId ? t("filtersOn") : t("filters")}</Chip>
      </div>
      {error && <EmptyState title={t("couldNotLoad")} body={t("couldNotLoadBody")} />}
      {empty}
      {rows.length > 0 && visible.length === 0 && filter === "pending" && <EmptyState title={t("allDone")} body={t("allDoneBody")} />}
      {groups.map(({ area, rows: list }) => {
        const all = rows.filter((r) => r.areaId === area.id && r.status !== "skipped");
        const limitN = shown[area.id] ?? PAGE_ROWS;
        return (
          <SocietySection
            key={area.id}
            name={area.name}
            done={all.filter((r) => r.status === "delivered").length}
            total={all.length}
            menu={
              <Button size="icon-sm" variant="ghost" aria-label={t("markAllIn", { name: area.name })} onClick={() => setMarkAllFor(area.id)}><CheckCheck /></Button>
            }
          >
            {list.slice(0, limitN).map((r) => <OwnerRow key={r.id} r={r} names={names} place={place(r)} onTap={() => tap(r)} onNot={() => setReasonFor([r.id])} onLong={() => setExceptionFor(r.id)} onMore={() => setExceptionFor(r.id)} />)}
            {list.length > limitN && <Button variant="ghost" block onClick={() => setShown((s) => ({ ...s, [area.id]: limitN + PAGE_ROWS }))}>{t("showMore", { count: list.length - limitN })}</Button>}
          </SocietySection>
        );
      })}
      {skipped.length > 0 && (
        <SocietySection name={t("skippedToday")} done={0} total={skipped.length} defaultOpen={false}>
          {skipped.map((r) => <OwnerRow key={r.id} r={r} names={names} place={place(r)} onTap={() => tap(r)} onLong={() => setExceptionFor(r.id)} />)}
        </SocietySection>
      )}
      {capped && <p className="text-caption text-warn">{t("capped")}</p>}

      <BottomSheet open={filtersOpen} onOpenChange={setFiltersOpen} title={t("filters")}>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <Select aria-label={t("item")} value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="">{t("allItems")}</option>
            {base.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </Select>
          <Select aria-label={t("route")} value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">{t("allRoutes")}</option>
            {base.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Button size="lg" onClick={() => setFiltersOpen(false)}>{t("shared:actions.done")}</Button>
        </div>
      </BottomSheet>
      <ReasonSheet open={!!reasonFor} onOpenChange={(o) => !o && setReasonFor(null)} onConfirm={(r, n) => notDelivered(reasonFor!, r, n)} />
      {exceptionRow && (
        <ExceptionSheet
          open
          onOpenChange={(o) => !o && setExceptionFor(null)}
          title={`${exceptionRow.spot} · ${exceptionRow.customerName}`}
          lines={exceptionRow.lines}
          extras={exceptionRow.extras}
          items={base.items}
          onPartial={(l) => partial(exceptionRow, l)}
          onNotDelivered={(r, n) => notDelivered([exceptionRow.id], r, n)}
          onExtra={(e) => extra(exceptionRow, e)}
          onAsPlanned={() => saveException(base.bid, exceptionRow.id, uid, { lines: exceptionRow.lines.map((l) => ({ ...l, delivered: null })), extras: exceptionRow.extras, mark: { status: "delivered" } })}
        />
      )}
      <ConfirmDialog
        open={!!markAllFor}
        onOpenChange={(o) => !o && setMarkAllFor(null)}
        title={t("markAllTitle", { place: markAllFor ? places[markAllFor] : "" })}
        body={t("markAllBody", { count: rows.filter((r) => r.areaId === markAllFor && r.status === "pending").length })}
        confirmLabel={t("markAllConfirm")}
        onConfirm={() => markAllFor && markAll(markAllFor)}
      />
    </>
  );
}

function OwnerRow({ r, names, place, onTap, onNot, onLong, onMore }: { r: DeliveryRow; names: Record<string, string>; place: string; onTap: () => void; onNot?: () => void; onLong: () => void; onMore?: () => void }) {
  const { t } = useTranslation(["today", "shared"]);
  const q = totalQty(r);
  const who = r.status !== "pending" && r.markedBy ? `${timeOf(r.markedAt)} · ${names[r.markedBy] ?? t("ownerName")}` : "";
  const meta = r.status === "notDelivered" ? `${r.reason ? reasonLabel(r.reason) : t("shared:status.notDelivered")} · ${timeOf(r.markedAt)}` : r.status === "delivered" ? who : r.status === "skipped" ? t("skippedByCustomer") : `${place} · ${itemsText(r)}`;
  const chip = changeChip(r);
  void onMore;
  return (
    <DeliveryCard
      name={r.customerName}
      meta={meta}
      qty={q.qty}
      unit={q.unit}
      status={cardStatus(r)}
      chip={chip ? <StatusChip tone="warn">{chip}</StatusChip> : undefined}
      onTap={onTap}
      onNotDelivered={r.status === "pending" ? onNot : undefined}
      onLongPress={onLong}
      className={r.pendingSync ? "opacity-90" : undefined}
    />
  );
}

