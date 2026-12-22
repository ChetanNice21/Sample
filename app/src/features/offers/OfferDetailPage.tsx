import { offerShareText, offerStatus, type OfferAudience } from "@doordelee/shared";
import { addDays, parseISO } from "date-fns";
import { format } from "@/i18n/date";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, Ban, Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { EmptyState } from "@/components/app/EmptyState";
import { OfferBanner } from "@/components/app/OfferBanner";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { whatsappUrl } from "@/features/setup/share";
import { db } from "@/lib/firebase";
import { deleteOffer, endOffer, offerCounts, toOfferRow, type OfferRow } from "./data";

const nice = (d: string) => format(parseISO(d), "EEE d MMM");

/** Owner's offer detail: what customers see, results, "Share on WhatsApp" (the free way to alert), end or delete. */
export default function OfferDetailPage() {
  const { base } = useOwner();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [offer, setOffer] = useState<OfferRow | null | "error">(null);
  const [counts, setCounts] = useState<{ seen: number; ordered: number } | null>(null);
  const [confirm, setConfirm] = useState<"end" | "delete" | null>(null);
  const now = new Date();

  useEffect(() => {
    let live = true;
    getDoc(doc(db, "businesses", base.bid, "offers", id)).then((s) => live && setOffer(s.exists() ? toOfferRow(s.id, s.data()) : "error")).catch(() => live && setOffer("error"));
    offerCounts(base.bid, id).then((c) => live && setCounts(c)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [base.bid, id]);

  const back = () => navigate(`/o/${base.bid}/offers`);
  if (offer === null) return <div className="h-40 animate-pulse rounded-[16px] bg-surface2" aria-busy />;
  if (offer === "error") return <EmptyState title="Offer not found" body="It may have been deleted." action={<Button onClick={back}>Back to offers</Button>} />;
  const status = offerStatus(offer, now);
  const aud = (a: OfferAudience) => (a.kind === "all" ? "All customers" : a.kind === "areas" ? `Societies: ${a.areaIds.map((x) => base.areas.find((y) => y.id === x)?.name ?? "Removed").join(", ")}` : a.kind === "customers" ? `${a.customerIds.length} selected customer${a.customerIds.length === 1 ? "" : "s"}` : "Earlier audience");
  const share = whatsappUrl(offerShareText(base.name, offer, nice(offer.validTill), location.origin));

  return (
    <>
      <header className="flex items-center gap-3">
        <button type="button" aria-label="Back" onClick={back} className="grid size-11 place-items-center rounded-full hover:bg-surface2"><ArrowLeft className="size-6" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-heading leading-tight">{offer.title}</h1>
          <p className="text-caption text-muted-foreground">{status === "scheduled" ? `Starts ${format(offer.startsAt, "EEE d MMM, h:mm a")}` : `Till ${nice(offer.validTill)}`} · {aud(offer.audience)}</p>
        </div>
        {status === "scheduled" ? <StatusChip tone="warn">Scheduled</StatusChip> : status === "active" ? <StatusChip tone="success">Active</StatusChip> : <StatusChip tone="pending">Expired</StatusChip>}
      </header>
      <OfferBanner vendorName={base.name} title={offer.title} offerText={offer.offerText} tail={`Till ${nice(offer.validTill)}`} color={offer.color} icon={offer.icon} />
      {offer.message && <p className="text-body">{offer.message}</p>}
      <section className="grid grid-cols-2 gap-3" aria-label="Results">
        <div className="rounded-[14px] border border-border bg-surface p-4"><p data-num className="font-display text-heading">{counts?.seen ?? "-"} <span className="text-label text-muted-foreground">of {offer.reach}</span></p><p className="text-caption text-muted-foreground">customers saw it</p></div>
        <div className="rounded-[14px] border border-border bg-surface p-4"><p data-num className="font-display text-heading">{counts?.ordered ?? "-"}</p><p className="text-caption text-muted-foreground">ordered</p></div>
      </section>
      <p className="text-meta text-muted-foreground">Customers who want an alert get the offer from WhatsApp. The app shows it on their home screen when they open it.</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button size="lg" block nativeButton={false} render={<a href={share} target="_blank" rel="noopener noreferrer" />}><Send aria-hidden /> Share on WhatsApp</Button>
        {status !== "expired" && <Button size="lg" variant="outline" block onClick={() => setConfirm("end")}><Ban aria-hidden /> End offer now</Button>}
        <Button size="lg" variant="destructive" block onClick={() => setConfirm("delete")}><Trash2 aria-hidden /> Delete</Button>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "delete" ? "Delete this offer?" : "End this offer now?"}
        body={confirm === "delete" ? "Customers stop seeing it and its results are removed." : "Customers stop seeing it. The results stay."}
        confirmLabel={confirm === "delete" ? "Delete offer" : "End offer"}
        destructive
        onConfirm={() => {
          const p = confirm === "delete" ? deleteOffer(base.bid, id) : endOffer(base.bid, id, format(addDays(new Date(Date.now() + 330 * 60_000), -1), "yyyy-MM-dd"));
          p.then(() => { toast.success(confirm === "delete" ? "Offer deleted" : "Offer ended"); back(); }).catch(() => toast.error("Could not change the offer. Check your connection."));
        }}
      />
    </>
  );
}
