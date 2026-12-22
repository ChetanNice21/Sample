import type { StaffInvite } from "@doordelee/shared";
import { Check, Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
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
    if (name.trim().length < 2) errs.name = "Enter the helper's name";
    if (!/^[6-9]\d{9}$/.test(phone)) errs.phone = "Enter a 10-digit mobile number";
    setErrors(errs);
    if (errs.name || errs.phone) return;
    setBusy(true);
    try {
      // One personal, single-use link per helper (7 days); it never replaces another helper's link.
      const made = await inviteHelper({ bid: data.bid, businessName: data.business.name, invites, name, phone });
      patch({ business: { staffInvites: made.invites } });
      window.open(whatsappUrl(staffInviteText(made.invite.name, data.business.name, made.invite.code!), phone), "_blank", "noopener");
      setName("");
      setPhone("");
    } catch {
      setErrors({ share: "Could not make the invite. Creating one needs an internet connection." });
    } finally {
      setBusy(false);
    }
  };

  const toggleArea = (inviteId: string, areaId: string) =>
    setInvites(invites.map((i) => (i.id === inviteId ? { ...i, areaIds: i.areaIds.includes(areaId) ? i.areaIds.filter((a) => a !== areaId) : [...i.areaIds, areaId] } : i)));

  return (
    <div className="flex flex-col gap-4">
      <StepCard title="Invite a helper">
        <FormField label="Helper name" error={errors.name}>
          <Input placeholder="e.g. Ramesh" value={name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />
        </FormField>
        <FormField label="Phone number" error={errors.phone}>
          <Input inputMode="numeric" maxLength={10} placeholder="10-digit mobile" value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setErrors({}); }} />
        </FormField>
        {errors.share && <p className="text-caption text-danger">{errors.share}</p>}
        <Button size="lg" onClick={share} disabled={busy}>
          <Send aria-hidden /> Share invite link on WhatsApp
        </Button>
        <p className="text-caption text-muted-foreground">This link is only for this helper and works once, for 7 days. When your helper joins, you approve them from the Customers screen. You can revoke it later in Settings.</p>
      </StepCard>

      {invites.length > 0 && (
        <StepCard title="Assign routes">
          {invites.map((inv) => (
            <div key={inv.id} className="flex flex-col gap-3 border-b border-border pb-4 last:border-b-0 last:pb-0">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-success-bg font-bold text-primary" aria-hidden>{inv.name[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-body font-semibold">{inv.name}</p>
                  <p className="text-caption text-muted-foreground">Invite sent · waiting to join</p>
                </div>
                <span className="rounded-full bg-surface2 px-3 py-1 text-meta font-bold text-muted-foreground">Pending</span>
                <Button size="icon-sm" variant="outline" aria-label={`Remove ${inv.name}`} onClick={() => void revokeInvite({ bid: data.bid, invites, invite: inv }).then((list) => patch({ business: { staffInvites: list } })).catch(() => setErrors({ share: "Could not revoke the link. It needs an internet connection." }))}>
                  <Trash2 />
                </Button>
              </div>
              {data.areas.length === 0 ? (
                <p className="text-caption text-muted-foreground">Add areas in step 3 to assign routes.</p>
              ) : (
                data.areas.map((a) => {
                  const on = inv.areaIds.includes(a.id);
                  return (
                    <label key={a.id} className="flex min-h-11 cursor-pointer items-center gap-3 has-focus-visible:outline-3 has-focus-visible:outline-success-bg">
                      <input type="checkbox" checked={on} onChange={() => toggleArea(inv.id, a.id)} className="peer sr-only" />
                      <span className={cn("grid size-6 place-items-center rounded-[6px] border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground")}>
                        {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
                      </span>
                      <span>
                        <span className="block text-body font-semibold">{a.name}</span>
                        <span className="block text-caption text-muted-foreground">{a.kind === "society" ? "Society" : "Houses"}</span>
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
