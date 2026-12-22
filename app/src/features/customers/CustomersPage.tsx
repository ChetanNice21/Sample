import { monthKey, today as todayKey, type Plan } from "@doordelee/shared";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { MoreHorizontal, Phone, Plus, Search, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { AmountText } from "@/components/app/AmountText";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { Select } from "@/components/app/SelectField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwner } from "@/features/owner/owner-context";
import { loadCustomers, loadDuesList, loadFirstPage, loadPageExtras, type CustomerRow, type DuesFilter } from "./data";
import { JoinRequests } from "./JoinRequests";
import { describePlan } from "./plan-text";

/** Customers (owner): search, filters, cards, pending join requests. */
export default function CustomersPage() {
  const { t } = useTranslation("customers");
  const { base } = useOwner();
  const navigate = useNavigate();
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [more, setMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const last = useRef<QueryDocumentSnapshot | undefined>(undefined);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | DuesFilter>("all");
  // "Dues pending" and "Due 2+ months" query every customer on the server (cached totals), not only loaded pages.
  const [duesRows, setDuesRows] = useState<{ kind: DuesFilter; rows: CustomerRow[] } | "error" | null>(null);
  const [areaId, setAreaId] = useState("");

  const loadAll = useCallback(async (fresh = false) => {
    try {
      const page = await loadFirstPage(base.bid, fresh);
      last.current = page.last;
      setRows(page.rows);
      setMore(page.more);
      setPlans(page.plans);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [base.bid]);
  useEffect(() => {
    // One-off fetch on mount; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll();
  }, [loadAll]);

  const loadMore = async () => {
    const page = await loadCustomers(base.bid, last.current);
    const extras = await loadPageExtras(base.bid, page.rows);
    last.current = page.last;
    setRows((r) => [...r, ...page.rows]);
    setPlans((p) => ({ ...p, ...extras.plans }));
    setMore(page.more);
  };
  useEffect(() => {
    if (filter === "all") return;
    let live = true;
    loadDuesList(base.bid, filter, monthKey(todayKey(base.tz)))
      .then(async (list) => {
        const extras = await loadPageExtras(base.bid, list.filter((c) => !plans[c.id]));
        if (!live) return;
        setPlans((p) => ({ ...p, ...extras.plans }));
        setDuesRows({ kind: filter, rows: list });
      })
      .catch(() => live && setDuesRows("error"));
    return () => {
      live = false;
    };
    // Plans already loaded are reused; reloading them would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, base.bid, base.tz]);

  // Searching looks through everyone, so load the remaining pages first.
  useEffect(() => {
    if (q && more) void loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, more]);

  const where = (c: CustomerRow) => {
    const area = base.areas.find((a) => a.id === c.areaId);
    const wing = area?.wings.find((w) => w.id === c.wingId)?.name;
    const spot = c.flat ? `${wing ? `${wing}-` : ""}${c.flat}` : c.houseNo ? t("houseSpot", { n: c.houseNo }) : "";
    return [area?.name, spot].filter(Boolean).join(" · ");
  };

  const source = filter === "all" ? rows : duesRows && duesRows !== "error" && duesRows.kind === filter ? duesRows.rows : null;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (source ?? []).filter(
      (c) => (!areaId || c.areaId === areaId) && (!needle || [c.name, c.flat, c.houseNo, c.phone].some((v) => v?.toLowerCase().includes(needle))),
    );
  }, [source, q, areaId]);

  return (
    <>
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-label font-semibold text-muted-foreground">
            {base.name}
            {state === "ready" && ` · ${t("customerCount", { count: rows.length, n: `${rows.length}${more ? "+" : ""}` })}`}
          </p>
          <h1 className="font-display text-heading">{t("customersTitle")}</h1>
        </div>
        <Button size="icon" aria-label={t("addCustomer")} onClick={() => navigate("new")}><Plus /></Button>
      </header>

      <JoinRequests onChanged={() => void loadAll(true)} />

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input aria-label={t("searchCustomers")} placeholder={t("searchPlaceholder")} className="pl-11" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ChipGroup label={t("filters")}>
          <Chip selected={filter === "all"} onClick={() => setFilter("all")}>{t("all")}</Chip>
          <Chip selected={filter === "dues"} onClick={() => setFilter("dues")}>{t("duesPending")}</Chip>
          <Chip selected={filter === "overdue"} onClick={() => setFilter("overdue")}>{t("overdue")}</Chip>
        </ChipGroup>
        {base.areas.length > 0 && (
          <Select aria-label={t("societyOrArea")} className="!h-11 !w-auto rounded-full" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">{t("allSocieties")}</option>
            {base.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        )}
      </div>

      {state === "loading" && <p className="text-muted-foreground" aria-busy>{t("loadingCustomers")}</p>}
      {state === "error" && <EmptyState title={t("loadFailed")} body={t("checkConnection")} action={<Button onClick={() => void loadAll(true)}>{t("tryAgain")}</Button>} />}
      {state === "ready" && rows.length === 0 && (
        <EmptyState title={t("noCustomersYet")} body={t("noCustomersBody")} action={<Button onClick={() => navigate("new")}><Plus aria-hidden /> {t("addCustomer")}</Button>} />
      )}
      {filter !== "all" && duesRows === "error" && <EmptyState title={t("duesLoadFailed")} body={t("checkConnection")} action={<Button onClick={() => setFilter("all")}>{t("showAllCustomers")}</Button>} />}
      {filter !== "all" && !source && duesRows !== "error" && <p className="text-muted-foreground" aria-busy>{t("loadingDues")}</p>}
      {state === "ready" && rows.length > 0 && source && shown.length === 0 && <p className="py-6 text-center text-muted-foreground">{t("noMatch")}</p>}

      <ul className="grid gap-3 min-[1200px]:grid-cols-2">
        {shown.map((c) => {
          const due = c.duePaise ?? 0;
          const plan = plans[c.id];
          return (
            <li key={c.id} className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <Link to={c.id} className="min-w-0">
                  <h2 className="font-display text-row font-bold break-words">{c.name}</h2>
                  <p className="text-caption text-muted-foreground">{where(c)}</p>
                </Link>
                {due > 0 ? <StatusChip tone="pending">{t("due")}</StatusChip> : c.linkedUid ? <StatusChip tone="success">{t("linked")}</StatusChip> : null}
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-body">{plan ? describePlan(base.items, plan.items, plan.schedule) : <span className="text-muted-foreground">{t("noDefaultOrder")}</span>}</p>
                {due > 0 && <AmountText paise={due} className="text-row" />}
              </div>
              <div className="flex gap-2">
                {c.phone ? (
                  <Button size="icon" variant="outline" aria-label={t("callName", { name: c.name })} nativeButton={false} render={<a href={`tel:+91${c.phone}`} />}><Phone /></Button>
                ) : (
                  <Button size="icon" variant="outline" aria-label={t("noPhone")} disabled><Phone /></Button>
                )}
                <Button className="min-w-0 flex-1" aria-label={t("whatsappBillFor", { name: c.name })} nativeButton={false} render={<Link to={`${c.id}/bill`} />}><Send aria-hidden /> <span className="truncate">{t("whatsappBill")}</span></Button>
                <Button size="icon" variant="outline" aria-label={t("viewCustomer")} nativeButton={false} render={<Link to={c.id} />}><MoreHorizontal /></Button>
              </div>
            </li>
          );
        })}
      </ul>
      {more && !q && filter === "all" && <Button variant="outline" onClick={() => void loadMore()}>{t("loadMore")}</Button>}
    </>
  );
}
