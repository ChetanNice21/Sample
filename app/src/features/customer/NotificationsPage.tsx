import { formatPaise, type PaymentClaim } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { isToday, isYesterday } from "date-fns";
import { format } from "@/i18n/date";
import { ArrowLeft, Bell, Check, Receipt, TriangleAlert } from "lucide-react";
import i18n from "i18next";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { EmptyState } from "@/components/app/EmptyState";
import { OfferGlyph } from "@/components/app/OfferBanner";
import { Toggle } from "@/components/app/Toggle";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/firebase";
import { cn } from "@/lib/utils";
import { useCustomer } from "./context";
import { useMyClaims } from "./pay";

const PAGE = 10;
type Kind = "offer" | "bill" | "delivery";
type Item = { id: string; kind: Kind; at: number; title: string; body: string; icon: ReactNode; offerColor?: string };

const when = (at: number) => {
  const d = new Date(at);
  if (Date.now() - at < 3_600_000 && Date.now() >= at) return i18n.t("customer:now");
  return isToday(d) ? format(d, "h:mm a") : isYesterday(d) ? i18n.t("customer:yesterday") : format(d, "d MMM");
};
const ts = (t: unknown) => (t as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? 0;

/** The customer's recent bills with this vendor: one small query (6 docs), opened only on this screen. */
function useRecentBills(bid: string, uid: string) {
  const [rows, setRows] = useState<{ id: string; month: string; at: number }[]>([]);
  useEffect(() => {
    let live = true;
    getDocs(query(collection(db, "businesses", bid, "bills"), where("customerUid", "==", uid), limit(6)))
      .then((s) => live && setRows(s.docs.map((d) => ({ id: d.id, month: (d.get("month") as string) ?? "", at: ts(d.get("createdAt")) }))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [bid, uid]);
  return rows;
}

/**
 * NTF_m / NTF_d: the in-app notification list (no push on the free plan). Nothing is stored for it: it is worked out
 * from documents the customer can already read (offers, bills, confirmed payments, upcoming holidays). Unread = newer
 * than the last time this list was opened on this device. Paginated by 10; offers can be muted per vendor.
 */
export default function NotificationsPage() {
  const { t } = useTranslation("customer");
  const { uid, vendor: v, offers, muted, setMuted, seenAt, markSeen } = useCustomer();
  const [tab, setTab] = useState<"all" | "offer" | "other">("all");
  const [shown, setShown] = useState(PAGE);
  const claims = useMyClaims(v.bid, uid);
  const bills = useRecentBills(v.bid, uid);
  const [lastSeen] = useState(() => seenAt[v.bid] ?? 0); // what was unread when the screen opened
  useEffect(() => {
    const t = setTimeout(() => markSeen(v.bid), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.bid]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    for (const o of offers.filter((x) => x.bid === v.bid)) {
      out.push({ id: `o-${o.id}`, kind: "offer", at: o.startsAt.getTime(), title: o.title, body: [o.offerText, t("offerTill", { date: format(new Date(`${o.validTill}T00:00:00`), "EEE d MMM") })].filter(Boolean).join(" · "), icon: <OfferGlyph color={o.color} icon={o.icon} /> });
    }
    for (const b of bills) out.push({ id: `b-${b.id}`, kind: "bill", at: b.at, title: t("billReady"), body: b.month ? t("billFrom", { period: periodLabel(b.month), name: v.name }) : t("billFromMonthly", { name: v.name }), icon: <Glyph><Receipt className="size-5" aria-hidden /></Glyph> });
    for (const c of claims.filter((x) => x.status !== "claimed")) out.push(claimItem(c));
    for (const h of v.holidays.filter((x) => x.createdAt)) out.push({ id: `h-${h.date}-${h.itemId}`, kind: "delivery", at: ts(h.createdAt), title: h.kind === "holiday" ? t("holiday") : t("outOfStock"), body: t(h.kind === "holiday" ? "holNoDelivery" : "holNotAvailable", { date: format(new Date(`${h.date}T00:00:00`), "EEE d MMM") }), icon: <Glyph warn><TriangleAlert className="size-5" aria-hidden /></Glyph> });
    return out.filter((i) => i.at > 0).sort((a, b) => b.at - a.at);
  }, [offers, bills, claims, v, t]);

  const list = items.filter((i) => tab === "all" || (tab === "offer" ? i.kind === "offer" : i.kind !== "offer"));
  const unread = items.filter((i) => i.at > lastSeen).length;
  const isMuted = muted.has(v.bid);
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <header className="flex items-center gap-3">
        <Link to={`/c/home?v=${v.bid}`} aria-label={t("back")} className="grid size-11 place-items-center rounded-full hover:bg-surface2"><ArrowLeft className="size-6" /></Link>
        <div>
          <h1 className="font-display text-heading leading-tight">{t("notifications")}</h1>
          <p className="text-caption text-muted-foreground">{unread > 0 ? t("unreadCount", { count: unread }) : t("allCaughtUp")}</p>
        </div>
      </header>
      <ChipGroup label={t("filter")}>
        <Chip selected={tab === "all"} onClick={() => setTab("all")}>{t("filterAll")}</Chip>
        <Chip selected={tab === "offer"} onClick={() => setTab("offer")}>{t("tabOffers")}</Chip>
        <Chip selected={tab === "other"} onClick={() => setTab("other")}>{t("filterOther")}</Chip>
      </ChipGroup>
      <section className="flex flex-col gap-2 rounded-[16px] border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-row font-bold">{t("offersFromName", { name: v.name })}</h2>
            <p className="text-caption text-muted-foreground">{t("turnOffOffers")}</p>
          </div>
          <Toggle label={t("offersFromName", { name: v.name })} checked={!isMuted} onChange={(on) => setMuted(v.bid, !on)} />
        </div>
        <p className="text-caption text-muted-foreground">{t("alwaysComeThrough")}</p>
      </section>
      {list.length === 0 ? (
        <EmptyState icon={Bell} title={t("nothingYet")} body={t("nothingYetBody")} />
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-[16px] border border-border bg-surface" aria-label={t("notifications")}>
          {list.slice(0, shown).map((i) => (
            <li key={i.id} className="flex items-start gap-3 p-4">
              <span className={cn("mt-4 size-2 shrink-0 rounded-full", i.at > lastSeen ? "bg-primary" : "bg-transparent")} aria-label={i.at > lastSeen ? t("unread") : undefined} />
              {i.icon}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-row font-bold">{i.kind === "offer" ? <Link to={`/c/offers/${i.id.slice(2)}?v=${v.bid}`} className="hover:underline">{i.title}</Link> : i.title}</p>
                  <span className="shrink-0 text-meta text-muted-foreground">{when(i.at)}</span>
                </div>
                <p className="text-caption text-muted-foreground">{i.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.length > shown && <Button variant="outline" block onClick={() => setShown((n) => n + PAGE)}>{t("showMore")}</Button>}
      <p className="text-center text-meta text-muted-foreground">{t("expiredRemoved")} {isMuted ? t("mutedHere") : ""}</p>
    </div>
  );
}

function Glyph({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return <span className={cn("grid size-11 shrink-0 place-items-center rounded-[12px]", warn ? "bg-warn-bg text-warn" : "bg-success-bg text-success")}>{children}</span>;
}

function claimItem(c: PaymentClaim & { id: string }): Item {
  const ok = c.status === "confirmed";
  return {
    id: `p-${c.id}`,
    kind: "bill",
    at: ts(c.decidedAt) || ts(c.createdAt),
    title: ok ? i18n.t("customer:payConfirmed") : i18n.t("customer:payNotReceived"),
    body: ok ? i18n.t("customer:amountReceived", { amount: formatPaise(c.confirmedPaise ?? c.amountPaise) }) : (c.rejectReason ?? i18n.t("customer:vendorDidNotReceive", { amount: formatPaise(c.amountPaise) })),
    icon: <Glyph warn={!ok}>{ok ? <Check className="size-5" aria-hidden /> : <TriangleAlert className="size-5" aria-hidden />}</Glyph>,
  };
}
