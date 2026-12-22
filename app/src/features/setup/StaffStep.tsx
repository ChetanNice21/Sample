import type { StaffInvite } from "@doordelee/shared";
import { Check, Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/components/app/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { StepCard } from "./WizardLayout";
import { saveInvites } from "./data";
import { inviteHelper, revokeInvite } from "@/features/staff/data";
import { staffInviteText, whatsappUrl } from "./share";
import type { StepProps } from "./steps";

export default function StaffStep({ data, patch, register }: StepProps) {
  const { t } = useTranslation("setup");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; share?: string }>({});
  const [busy, setBusy] = useState(false);
  const invites = data.business.staffInvites;

  useEffect(() => register(() => true));

  const setInvites = (list: StaffInvite[]) => {
    saveInvites(data.bid, list);
    patch({ business: { staffInvites: list } });
  };

  const share = async () => {
    const errs: typeof errors = {};
    if (name.trim().length < 2) errs.name = t("errHelperName");
    if (!/^[6-9]\d{9}$/.test(phone)) errs.phone = t("errPhone");
    setErrors(errs);
    if (errs.name || errs.phone) return;
    setBusy(true);
    try {
      // One personal, single-use link per helper (7 days); it never replaces another helper's link.
      const made = await inviteHelper({ bid: data.bid, businessName: data.business.name, invites, name, phone });
      patch({ business: { staffInvites: made.invites } });
      window.open(whatsappUrl(staffInviteText(made.invite.name, data.business.name, made.invite.code!, data.business.lang), phone), "_blank", "noopener");
      setName("");
      setPhone("");
    } catch {
      setErrors({ share: t("shareFailed") });
    } finally {
      setBusy(false);
    }
  };

  const toggleArea = (inviteId: string, areaId: string) =>
    setInvites(invites.map((i) => (i.id === inviteId ? { ...i, areaIds: i.areaIds.includes(areaId) ? i.areaIds.filter((a) => a !== areaId) : [...i.areaIds, areaId] } : i)));

  return (
    <div className="flex flex-col gap-4">
      <StepCard title={t("inviteHelper")}>
        <FormField label={t("helperName")} error={errors.name}>
          <Input placeholder={t("helperPh")} value={name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />
        </FormField>
        <FormField label={t("phoneNumber")} error={errors.phone}>
          <Input inputMode="numeric" maxLength={10} placeholder={t("phonePh")} value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setErrors({}); }} />
        </FormField>
        {errors.share && <p className="text-caption text-danger">{errors.share}</p>}
        <Button size="lg" onClick={share} disabled={busy}>
          <Send aria-hidden /> {t("shareInvite")}
        </Button>
        <p className="text-caption text-muted-foreground">{t("inviteNote")}</p>
      </StepCard>

      {invites.length > 0 && (
        <StepCard title={t("assignRoutes")}>
          {invites.map((inv) => (
            <div key={inv.id} className="flex flex-col gap-3 border-b border-border pb-4 last:border-b-0 last:pb-0">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-primary-soft font-bold text-primary" aria-hidden>{inv.name[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-body font-semibold">{inv.name}</p>
                  <p className="text-caption text-muted-foreground">{t("inviteSent")}</p>
                </div>
                <span className="rounded-full bg-surface2 px-3 py-1 text-meta font-bold text-muted-foreground">{t("pending")}</span>
                <Button size="icon-sm" variant="outline" aria-label={t("removeName", { name: inv.name })} onClick={() => void revokeInvite({ bid: data.bid, invites, invite: inv }).then((list) => patch({ business: { staffInvites: list } })).catch(() => setErrors({ share: t("revokeFailed") }))}>
                  <Trash2 />
                </Button>
              </div>
              {data.areas.length === 0 ? (
                <p className="text-caption text-muted-foreground">{t("addAreasFirst")}</p>
              ) : (
                data.areas.map((a) => {
                  const on = inv.areaIds.includes(a.id);
                  return (
                    <label key={a.id} className="flex min-h-11 cursor-pointer items-center gap-3 has-focus-visible:outline-3 has-focus-visible:outline-ring has-focus-visible:outline-offset-2">
                      <input type="checkbox" checked={on} onChange={() => toggleArea(inv.id, a.id)} className="peer sr-only" />
                      <span className={cn("grid size-6 place-items-center rounded-[6px] border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground")}>
                        {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
                      </span>
                      <span>
                        <span className="block text-body font-semibold">{a.name}</span>
                        <span className="block text-caption text-muted-foreground">{a.kind === "society" ? t("kindSociety") : t("kindHouses")}</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          ))}
        </StepCard>
      )}
    </div>
  );
}
