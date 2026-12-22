import { duesEntries, nextToSend, sendProgress, withDues } from "@doordelee/shared";
import { periodLabel } from "@/i18n/format";
import { ArrowLeft, Check, Send } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { EmptyState } from "@/components/app/EmptyState";
import { StatusChip } from "@/components/app/StatusChip";
import { AmountText } from "@/components/app/AmountText";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { whatsappUrl } from "@/features/setup/share";
import { markBillSent } from "./data";
import { billText } from "./message";
import { loadSendPage, type SendRow } from "./send";

/**
 * Send bills one by one (D4). WhatsApp has no free bulk API, so the owner taps through the list: "Open WhatsApp" opens
 * the customer's own wa.me chat with their bill (this vendor's only), "Mark sent" stores `sentAt` on the bill doc.
 * Works on the last closed month's stored bills.
 */
export default function BulkSendPage() {
  const { base } = useOwner();
  const navigate = useNavigate();
  const month = base.closedThrough;
  const [rows, setRows] = useState<SendRow[]>([]);
  const [more, setMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [tries, setTries] = useState(0);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const last = useRef<QueryDocumentSnapshot | undefined>(undefined);

  useEffect(() => {
    if (!month) return;
    let live = true;
    loadSendPage(base.bid, month)
      .then((p) => {
        if (!live) return;
        last.current = p.last;
        setRows(p.rows);
        setMore(p.more);
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [base.bid, month, tries]);

  const loadMore = async () => {
    if (!month) return;
    try {
      const p = await loadSendPage(base.bid, month, last.current);
      last.current = p.last;
      setRows((r) => [...r, ...p.rows]);
      setMore(p.more);
    } catch {
      toast.error("Could not load more. Check your connection.");
    }
  };

  const items = useMemo(
    () =>
      rows
        .map((r) => ({ ...r, sent: !!r.sentAt, skipped: skipped.has(r.id), settled: (r.customer.duePaise ?? 0) <= 0 }))
        .sort((a, b) => (a.customer.areaId ?? "").localeCompare(b.customer.areaId ?? "") || a.customer.name.localeCompare(b.customer.name)),
    [rows, skipped],
  );
  const next = nextToSend(items);
  const progress = sendProgress(items);
  const spot = (c: SendRow["customer"]) => [base.areas.find((a) => a.id === c.areaId)?.name, c.flat ?? (c.houseNo ? `House ${c.houseNo}` : "")].filter(Boolean).join(" · ");

  const head = (
    <header className="flex items-center gap-3">
      <Button size="icon-sm" variant="outline" aria-label="Back" onClick={() => navigate("../billing")}><ArrowLeft /></Button>
      <div className="min-w-0">
        <h1 className="font-display text-heading">{month ? `Send ${periodLabel(month, false).split(" ")[0]} bills` : "Send bills"}</h1>
        <p className="truncate text-caption text-muted-foreground">{base.name}</p>
      </div>
    </header>
  );
  if (!month) return <>{head}<EmptyState title="No closed month yet" body="Close a month on the Billing tab first. Then you can send its bills one by one." action={<Button onClick={() => navigate("../billing")}>Go to Billing</Button>} /></>;
  if (state === "error") return <>{head}<EmptyState title="Could not load the bills" body="Check your connection and try again." action={<Button onClick={() => { setState("loading"); setTries((n) => n + 1); }}>Try again</Button>} /></>;
  if (state === "loading") return <>{head}<p className="text-muted-foreground" aria-busy>Loading bills…</p></>;

  const open = (r: SendRow) => {
    const bill = withDues(r.charges, duesEntries(r.customer.dues), { billInLedger: r.charges.charges });
    window.open(whatsappUrl(billText(base, r.customer, bill), r.customer.phone ?? undefined), "_blank", "noopener");
  };
  const markSent = (r: SendRow) => {
    markBillSent(base.bid, r.id, month).catch(() => toast.error("Could not mark the bill as sent."));
    setRows((all) => all.map((x) => (x.id === r.id ? { ...x, sentAt: new Date() } : x)));
  };

  return (
    <>
      {head}
      <div className="flex flex-col gap-2" role="group" aria-label="Progress">
        <div className="flex items-baseline justify-between text-row font-bold"><span>{progress.sent} of {progress.total} sent</span><span className="text-muted-foreground">{progress.percent}%</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} /></div>
      </div>
      {next ? (
        <section aria-label="Up next" className="flex flex-col gap-3 rounded-[16px] border-2 border-primary bg-surface p-4">
          <p className="text-meta font-bold tracking-wide text-muted-foreground uppercase">Up next</p>
          <h2 className="font-display text-heading break-words">{next.customer.name}</h2>
          <p className="text-caption text-muted-foreground">{spot(next.customer)} · <AmountText paise={next.customer.duePaise ?? 0} /></p>
          {!next.customer.phone && <p className="text-caption text-muted-foreground">No phone number saved: WhatsApp will ask who to send it to.</p>}
          <Button size="lg" onClick={() => open(next)}><Send aria-hidden /> Open WhatsApp</Button>
          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" variant="outline" onClick={() => setSkipped((s) => new Set(s).add(next.id))}>Skip</Button>
            <Button size="lg" variant="secondary" onClick={() => markSent(next)}><Check aria-hidden /> Mark sent</Button>
          </div>
        </section>
      ) : (
        <p className="rounded-[16px] border border-border bg-surface p-4 text-center text-body">{progress.total === 0 ? "Nobody has dues to bill." : "All bills are sent."}{skipped.size > 0 && <> <button type="button" className="font-bold text-primary underline" onClick={() => setSkipped(new Set())}>Show {skipped.size} skipped again</button></>}</p>
      )}
      <ul className="flex flex-col divide-y divide-border rounded-[16px] border border-border bg-surface px-4">
        {items.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-row font-bold">{r.customer.name}</span>
              <span className="block truncate text-caption text-muted-foreground">{spot(r.customer)}</span>
            </span>
            {r.sent ? <StatusChip status="sent" /> : r.settled ? <StatusChip status="paid" /> : r.skipped ? <StatusChip tone="warn">Skipped</StatusChip> : <StatusChip status="waiting" />}
          </li>
        ))}
      </ul>
      {more && <Button variant="outline" onClick={() => void loadMore()}>Load more</Button>}
      <p className="text-center text-caption text-muted-foreground">Each customer gets their own bill from {base.name} only.</p>
    </>
  );
}
