import type { JoinRequest } from "@doordelee/shared";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { Check, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOwner } from "@/features/owner/owner-context";
import { db } from "@/lib/firebase";
import { approveJoinRequest, rejectJoinRequest } from "@/lib/join";
import { findAtSameAddress, type CustomerRow } from "./data";

type Row = { req: JoinRequest; match: CustomerRow | null };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Pending join requests (up to 50). D5 replaces this in Step 7. */
export function JoinRequests({ onChanged }: { onChanged: () => void }) {
  const { base } = useOwner();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const snap = await getDocs(query(collection(db, "businesses", base.bid, "joinRequests"), where("status", "==", "pending"), limit(50)));
    const reqs = snap.docs.map((d) => d.data() as JoinRequest);
    const out = await Promise.all(
      reqs.map(async (req) => ({
        req,
        match:
          req.kind === "customer" && !req.customerId
            ? await findAtSameAddress(base.bid, { areaId: req.areaId, wingId: req.wingId, flat: req.flat, houseNo: req.houseNo })
            : null,
      })),
    );
    setRows(out);
  }, [base.bid]);
  useEffect(() => {
    // One-off fetch on mount; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!rows.length) return null;

  const describeWhere = (r: JoinRequest) => {
    const area = base.areas.find((a) => a.id === r.areaId);
    const wing = area?.wings.find((w) => w.id === r.wingId)?.name;
    return r.kind === "staff" ? "Delivery helper" : [area?.name, wing && `Wing ${wing}`, r.flat ? `flat ${r.flat}` : r.houseNo ? `house ${r.houseNo}` : ""].filter(Boolean).join(" · ") || "Existing customer";
  };

  const act = async (r: JoinRequest, fn: () => Promise<void>, done: string) => {
    setBusy(r.uid);
    try {
      await fn();
      toast.success(done);
      await load();
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error && e.message === "invite-closed" ? "This invite was already used or revoked. Decline the request and invite the helper again." : "Could not save. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const approve = (req: JoinRequest, link?: CustomerRow) => {
    // Staff: the helper's own single-use link says which invite (and route) it is. Old shared-code invites match by name.
    const own = req.kind === "staff" ? base.staffInvites.find((i) => i.code === req.code) : undefined;
    const invite = own ?? (req.kind === "staff" ? base.staffInvites.find((i) => !i.code && norm(i.name) === norm(req.name)) : undefined);
    return act(
      req,
      () =>
        approveJoinRequest(link ? { ...req, customerId: link.id } : req, base.name, {
          areaIds: invite?.areaIds,
          inviteCode: own?.code ?? undefined,
          remainingInvites: invite ? base.staffInvites.filter((i) => i.id !== invite.id) : undefined,
        }),
      link ? `Linked to ${link.name}` : `${req.name} approved`,
    );
  };

  return (
    <section aria-label="Join requests" className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
      <h2 className="flex items-center gap-2 font-display text-group">
        Join requests
        <span className="grid min-w-6 place-items-center rounded-full bg-primary px-1.5 text-meta font-bold text-primary-foreground">{rows.length}</span>
      </h2>
      <ul className="flex flex-col divide-y divide-border">
        {rows.map(({ req, match }) => (
          <li key={req.uid} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <div>
              <p className="text-row font-bold">{req.name}</p>
              <p className="text-caption text-muted-foreground">{describeWhere(req)}</p>
              {match && <p className="text-caption font-semibold text-warn">{match.name} already lives here.</p>}
              {req.kind === "staff" && (base.staffInvites.find((i) => i.code === req.code) ?? base.staffInvites.find((i) => !i.code && norm(i.name) === norm(req.name)))?.areaIds.length ? (
                <p className="text-caption text-muted-foreground">Routes from your invite will be assigned.</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {match ? (
                <>
                  <Button size="sm" disabled={busy === req.uid} onClick={() => void approve(req, match)}><Check aria-hidden /> Link to {match.name.split(" ")[0]}</Button>
                  <Button size="sm" variant="outline" disabled={busy === req.uid} onClick={() => void approve(req)}>Add as new</Button>
                </>
              ) : (
                <Button size="sm" disabled={busy === req.uid} onClick={() => void approve(req)}><Check aria-hidden /> Approve</Button>
              )}
              <Button size="sm" variant="outline" disabled={busy === req.uid} onClick={() => void act(req, () => rejectJoinRequest(req), "Declined")}>
                <X aria-hidden /> Decline
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
