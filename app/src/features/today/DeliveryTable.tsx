import { useTranslation } from "react-i18next";
import { rowSelectionFeature, tableFeatures, useTable, type ColumnDef, type RowSelectionState } from "@tanstack/react-table";
import { useMemo } from "react";
import { StatusChip } from "@/components/app/StatusChip";
import { QtyText } from "@/components/app/QtyText";
import { cn } from "@/lib/utils";
import type { DeliveryRow } from "./data";
import { changeChip, isChanged, itemsText, timeOf, totalQty } from "./helpers";

const features = tableFeatures({ rowSelectionFeature });

/** Desktop Today table (TD_d): checkbox, customer, flat, items, qty, status, delivered by. */
export function DeliveryTable({
  rows,
  places,
  names,
  selection,
  onSelection,
  activeId,
  onActive,
}: {
  rows: DeliveryRow[];
  /** Area name by id. */
  places: Record<string, string>;
  /** Display name by uid. */
  names: Record<string, string>;
  selection: RowSelectionState;
  onSelection: (s: RowSelectionState) => void;
  activeId: string | null;
  onActive: (id: string) => void;
}) {
  const { t } = useTranslation(["today", "shared"]);
  const columns = useMemo<ColumnDef<typeof features, DeliveryRow>[]>(
    () => [
      { id: "customer", header: t("table.customer"), accessorFn: (r) => r.customerName },
      { id: "flat", header: t("table.flat"), accessorFn: (r) => `${places[r.areaId] ?? ""} ${r.spot}`.trim() },
      { id: "items", header: t("table.items"), accessorFn: (r) => itemsText(r) },
      { id: "qty", header: t("table.qty"), accessorFn: (r) => totalQty(r).qty },
      { id: "status", header: t("table.status"), accessorFn: (r) => r.status },
      { id: "by", header: t("table.by"), accessorFn: (r) => r.markedBy ?? "" },
    ],
    [places, t],
  );
  const table = useTable({
    features,
    columns,
    data: rows,
    getRowId: (r) => r.id,
    state: { rowSelection: selection },
    onRowSelectionChange: (u) => onSelection(typeof u === "function" ? u(selection) : u),
    enableRowSelection: true,
  });

  return (
    <div className="overflow-x-auto rounded-[14px] border border-border bg-surface">
      <table className="w-full min-w-[720px] border-collapse text-left">
        <thead>
          <tr className="border-b border-border text-meta font-bold tracking-wide text-muted-foreground uppercase">
            <th className="w-12 py-3 pl-4">
              <input
                type="checkbox"
                aria-label={t("table.selectAll")}
                className="size-5 accent-primary"
                checked={rows.length > 0 && rows.every((r) => selection[r.id])}
                onChange={(e) => onSelection(e.target.checked ? Object.fromEntries(rows.map((r) => [r.id, true])) : {})}
              />
            </th>
            {table.getHeaderGroups()[0]!.headers.map((h) => (
              <th key={h.id} className={cn("px-2 py-3", h.id === "qty" && "text-right")}>{String(h.column.columnDef.header)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => {
            const r = row.original;
            const chip = changeChip(r);
            return (
              <tr
                key={row.id}
                onClick={() => onActive(r.id)}
                // Keyboard: Tab to the row, Enter or Space opens it in the side panel (same as a click).
                tabIndex={0}
                aria-selected={activeId === r.id}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onActive(r.id);
                  }
                }}
                className={cn("cursor-pointer border-b border-border last:border-b-0 hover:bg-surface2/60", (activeId === r.id || selection[r.id]) && "bg-primary-soft/70")}
              >
                <td className="py-3 pl-4" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={t("table.select", { name: r.customerName })} className="size-5 accent-primary" checked={!!selection[r.id]} onChange={row.getToggleSelectedHandler()} />
                </td>
                <td className="px-2 py-3 text-row font-bold">{r.customerName}</td>
                <td className="px-2 py-3 text-body text-muted-foreground">{places[r.areaId]} {r.spot}</td>
                <td className="px-2 py-3 text-body">{r.lines.map((l) => l.itemName.split(" ")[0]).join(", ")}</td>
                <td className="px-2 py-3 text-right"><QtyText qty={totalQty(r).qty} unit={totalQty(r).unit} /></td>
                <td className="px-2 py-3">
                  {r.status === "delivered" ? <StatusChip status="delivered" /> : r.status === "notDelivered" ? <StatusChip status="notDelivered" /> : r.status === "skipped" ? <StatusChip status="skipped" /> : isChanged(r) ? <StatusChip status="changed" /> : <StatusChip status="pending" />}
                  {chip && <span className="mt-1 block text-meta text-muted-foreground">{chip}</span>}
                </td>
                <td className="px-2 py-3 text-body text-muted-foreground">
                  {r.status === "pending" || !r.markedBy ? "—" : `${names[r.markedBy] ?? t("ownerName")} ${timeOf(r.markedAt)}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
