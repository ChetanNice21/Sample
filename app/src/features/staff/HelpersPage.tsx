import { today as todayKey, type StaffInvite } from "@doordelee/shared";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Send, Trash2, UserCheck, UserX, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { EmptyState } from "@/components/app/EmptyState";
import { FormField } from "@/components/app/FormField";
import { StatusChip } from "@/components/app/StatusChip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOwner } from "@/features/owner/owner-context";
import { saveInvites } from "@/features/setup/data";
import { staffInviteText, whatsappUrl } from "@/features/setup/share";
import { ensureOwnerUid, inviteHelper, loadHelpers, removeHelper, renewInvite, revokeInvite, saveRoute, takeOverRoute, type Helper } from "./data";

const DAY = 86_400_000;
const card = "flex flex-col gap-3 rounded-[16px] border border-border bg-surface p-4";

/**
 * Helpers and routes (Settings): assign areas to each helper, set the order they walk them, take a helper's route over
 * for the day, and give each helper their own single-use invite link (7 days, revocable). Helpers are matched to a route
 * by their link, never by a phone number they type.
 */
export default function HelpersPage() {
  const { t } = useTranslation(["staff", "common", "shared"]);
  const { base, refresh } = useOwner();
  const navigate = useNavigate();
  const today = todayKey(base.tz);
  const [now] = useState(() => Date.now());
  const [helpers, setHelpers] = useState<Helper[] | "error" | null>(null);
  const [invites, setInvites] = useState<StaffInvite[]>(base.staffInvites);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Helper | null>(null);

  const load = useCallback(() => loadHelpers(base.bid).then(setHelpers).catch(() => setHelpers("error")), [base.bid]);
  useEffect(() => {
    void load();
    if (!base.demo) ensureOwnerUid(base.bid);
  }, [load, base.bid, base.demo]);

  const areaName = (id: string) => base.areas.find((a) => a.id === id)?.name ?? t("removedArea");
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try {
      await fn();
      if (ok) toast.success(ok);
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  // ---- Helpers who have joined ----
  const setRoute = (h: Helper, areaIds: string[]) => {
    setHelpers((cur) => (Array.isArray(cur) ? cur.map((x) => (x.uid === h.uid ? { ...x, areaIds } : x)) : cur));
    void act(() => saveRoute(base.bid, h, areaIds));
  };
  const move = (h: Helper, i: number, d: -1 | 1) => {
    const next = [...h.areaIds];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setRoute(h, next);
  };
  const takeOver = (h: Helper, give: boolean) =>
    act(async () => {
      await takeOverRoute(base.bid, h, today, give);
      setHelpers((cur) => (Array.isArray(cur) ? cur.map((x) => (x.uid === h.uid ? { ...x, takeoverDate: give ? null : today } : x)) : cur));
      if (!give) navigate(`../route/${h.uid}`);
    }, give ? t("routeBack", { name: h.name ?? t("helper") }) : undefined);

  // ---- Invites ----
  const invite = async () => {
    const errs: typeof errors = {};
    if (name.trim().length < 2) errs.name = t("errName");
    if (!/^[6-9]\d{9}$/.test(phone)) errs.phone = t("errPhone");
    setErrors(errs);
    if (errs.name || errs.phone) return;
    await act(async () => {
      const made = await inviteHelper({ bid: base.bid, businessName: base.name, invites, name, phone });
      setInvites(made.invites);
      refresh();
      window.open(whatsappUrl(staffInviteText(made.invite.name, base.name, made.invite.code!), phone), "_blank", "noopener");
      setName("");
      setPhone("");
    });
  };
  const shareInvite = (inv: StaffInvite) =>
    act(async () => {
      let code = inv.code ?? null;
      const expired = Date.now() - inv.invitedAt > 7 * DAY;
      if (!code || expired) {
        const r = await renewInvite({ bid: base.bid, businessName: base.name, invites, invite: inv });
        code = r.code;
        setInvites(r.invites);
        refresh();
      }
      window.open(whatsappUrl(staffInviteText(inv.name, base.name, code), inv.phone), "_blank", "noopener");
    });
  const revoke = (inv: StaffInvite) =>
    act(async () => {
      setInvites(await revokeInvite({ bid: base.bid, invites, invite: inv }));
      refresh();
    }, t("inviteRevoked", { name: inv.name }));
  const toggleInviteArea = (inv: StaffInvite, areaId: string) => {
    const list = invites.map((i) => (i.id === inv.id ? { ...i, areaIds: i.areaIds.includes(areaId) ? i.areaIds.filter((a) => a !== areaId) : [...i.areaIds, areaId] } : i));
    setInvites(list);
    saveInvites(base.bid, list);
    refresh();
  };

  const assigned = new Set((Array.isArray(helpers) ? helpers : []).flatMap((h) => h.areaIds));
  const unassigned = base.areas.filter((a) => !assigned.has(a.id));
  const list = Array.isArray(helpers) ? helpers : [];

  return (
    <>
      <header className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" aria-label={t("common:back")} nativeButton={false} render={<Link to=".." relative="path" />}><ArrowLeft /></Button>
        <div>
          <p className="text-label font-semibold text-muted-foreground">{base.name}</p>
          <h1 className="font-display text-heading">{t("title")}</h1>
        </div>
      </header>

      {helpers === "error" && <EmptyState title={t("loadFailedTitle")} body={t("loadFailedBody")} action={<Button onClick={() => void load()}>{t("shared:actions.retry")}</Button>} />}
      {helpers === null && <p className="text-caption text-muted-foreground">{t("shared:actions.loading")}</p>}
      {Array.isArray(helpers) && list.length === 0 && invites.length === 0 && <p className="text-caption text-muted-foreground">{t("noHelpers")}</p>}
      {unassigned.length > 0 && list.length > 0 && (
        <p className="rounded-[12px] bg-warn-bg px-4 py-3 text-label font-semibold text-warn">
          {t("unassigned", { areas: unassigned.map((a) => a.name).join(", ") })}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {list.map((h) => {
          const covering = h.takeoverDate === today;
          const free = base.areas.filter((a) => !h.areaIds.includes(a.id));
          return (
            <section key={h.uid} aria-label={h.name ?? t("helper")} className={card}>
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-primary-soft font-bold text-primary" aria-hidden>{(h.name ?? t("helper"))[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-group">{h.name ?? t("helper")}</h2>
                  <p className="text-caption text-muted-foreground">{h.areaIds.length ? t("areasOnRoute", { count: h.areaIds.length }) : t("noRoute")}</p>
                </div>
                {covering && <StatusChip tone="warn">{t("youCover")}</StatusChip>}
              </div>
              <ol className="flex flex-col divide-y divide-border rounded-[12px] border border-border" aria-label={t("routeOrder", { name: h.name ?? t("helper") })}>
                {h.areaIds.map((id, i) => (
                  <li key={id} className="flex items-center gap-2 px-3 py-2">
                    <span className="w-5 text-caption font-bold text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0 flex-1 text-body font-semibold">{areaName(id)}</span>
                    <Button size="icon-sm" variant="outline" aria-label={t("moveUp", { area: areaName(id) })} disabled={busy || i === 0} onClick={() => move(h, i, -1)}><ArrowUp /></Button>
                    <Button size="icon-sm" variant="outline" aria-label={t("moveDown", { area: areaName(id) })} disabled={busy || i === h.areaIds.length - 1} onClick={() => move(h, i, 1)}><ArrowDown /></Button>
                    <Button size="icon-sm" variant="outline" aria-label={t("removeFromRoute", { area: areaName(id) })} disabled={busy} onClick={() => setRoute(h, h.areaIds.filter((a) => a !== id))}><X /></Button>
                  </li>
                ))}
                {h.areaIds.length === 0 && <li className="px-3 py-3 text-caption text-muted-foreground">{t("addAreaBelow")}</li>}
              </ol>
              {free.length > 0 && (
                <div className="flex flex-wrap gap-2" role="group" aria-label={t("addArea")}>
                  {free.map((a) => (
                    <Button key={a.id} size="sm" variant="outline" disabled={busy} onClick={() => setRoute(h, [...h.areaIds, a.id])}><Plus aria-hidden /> {a.name}</Button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {covering ? (
                  <>
                    <Button size="sm" nativeButton={false} render={<Link to={`../route/${h.uid}`} />}><UserCheck aria-hidden /> {t("openRoute")}</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void takeOver(h, true)}>{t("giveBack")}</Button>
                  </>
                ) : (
                  <Button size="sm" disabled={busy || h.areaIds.length === 0} onClick={() => void takeOver(h, false)}><UserCheck aria-hidden /> {t("takeOver")}</Button>
                )}
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setRemoving(h)}><UserX aria-hidden /> {t("removeHelper")}</Button>
              </div>
            </section>
          );
        })}
      </div>

      {invites.length > 0 && (
        <section aria-label={t("invitesWaitingAria")} className={card}>
          <h2 className="font-display text-group">{t("invitesWaiting")}</h2>
          {invites.map((inv) => {
            const expired = inv.code ? now - inv.invitedAt > 7 * DAY : false;
            return (
              <div key={inv.id} className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-semibold">{inv.name}</p>
                    <p className="text-caption text-muted-foreground">
                      {inv.code ? (expired ? t("linkExpired") : t("ownLink")) : t("olderLink")}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void shareInvite(inv)}><Send aria-hidden /> {inv.code && !expired ? t("shareLink") : t("newLink")}</Button>
                  <Button size="icon-sm" variant="outline" aria-label={t("revokeInvite", { name: inv.name })} disabled={busy} onClick={() => void revoke(inv)}><Trash2 /></Button>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label={t("routeFor", { name: inv.name })}>
                  {base.areas.map((a) => {
                    const on = inv.areaIds.includes(a.id);
                    return (
                      <Button key={a.id} size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => toggleInviteArea(inv, a.id)}>{a.name}</Button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <p className="text-caption text-muted-foreground">{t("inviteNote")}</p>
        </section>
      )}

      <section aria-label={t("inviteTitle")} className={card}>
        <h2 className="font-display text-group">{t("inviteTitle")}</h2>
        <FormField label={t("helperName")} error={errors.name}>
          <Input placeholder={t("helperNameHint")} value={name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />
        </FormField>
        <FormField label={t("phone")} error={errors.phone}>
          <Input inputMode="numeric" maxLength={10} placeholder={t("phoneHint")} value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setErrors({}); }} />
        </FormField>
        <Button size="lg" disabled={busy} onClick={() => void invite()}><Send aria-hidden /> {t("shareOnWhatsApp")}</Button>
        <p className="text-caption text-muted-foreground">{t("inviteExplain")}</p>
      </section>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t("removeTitle", { name: removing?.name ?? t("thisHelper") })}
        body={t("removeBody")}
        confirmLabel={t("removeHelper")}
        destructive
        onConfirm={() => {
          const h = removing!;
          setRemoving(null);
          void act(async () => {
            await removeHelper(base.bid, h.uid);
            await load();
          }, t("removed", { name: h.name ?? t("helper") }));
        }}
      />
    </>
  );
}
