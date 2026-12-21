import { zodResolver } from "@hookform/resolvers/zod";
import { FlaskConical } from "lucide-react";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { FormField } from "@/components/app/FormField";
import { Toggle } from "@/components/app/Toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StepCard } from "./WizardLayout";
import { createBusiness, createDemoBusiness, saveProfile, type ProfileInput, type SetupData } from "./data";
import type { SetupPatch } from "./steps";

const phone = z.string().regex(/^$|^[6-9]\d{9}$/, "Enter a 10-digit mobile number");

const profileSchema = z.object({
  name: z.string().trim().max(80, "Keep it under 80 letters"),
  ownerName: z.string().trim().max(80, "Keep it under 80 letters"),
  phone,
  waSame: z.boolean(),
  whatsapp: phone,
  upiId: z.string().trim().regex(/^$|^[\w.-]{2,}@[a-zA-Z]{2,}$/, "Looks wrong. It should look like name@bank"),
  lang: z.enum(["en", "hi", "mr"]),
});
type ProfileForm = z.infer<typeof profileSchema>;

const toInput = (f: ProfileForm): ProfileInput => ({
  name: f.name.trim(),
  ownerName: f.ownerName.trim(),
  phone: f.phone,
  whatsapp: f.waSame ? f.phone : f.whatsapp,
  upiId: f.upiId.trim(),
  lang: f.lang,
});

function defaultsFrom(b: SetupData["business"] | null, ownerName: string): ProfileForm {
  return {
    name: !b || b.name === "My business" ? "" : b.name,
    ownerName: b?.ownerName ?? ownerName,
    phone: b?.phone ?? "",
    waSame: !b?.whatsapp || b.whatsapp === b.phone,
    whatsapp: b?.whatsapp ?? "",
    upiId: b?.upiId ?? "",
    lang: b?.lang ?? "en",
  };
}

/** Step 1. With no business yet, Next creates it (and the owner's member doc); otherwise it saves the profile. */
export default function BusinessStep({
  data,
  userName,
  patch,
  register: registerNext,
  onCreated,
  onSample,
}: {
  data: SetupData | null;
  userName: string;
  patch: (p: SetupPatch) => void;
  register: (onNext: () => boolean | Promise<boolean>) => void;
  onCreated: (bid: string) => void;
  onSample: (bid: string) => void;
}) {
  const form = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: defaultsFrom(data?.business ?? null, userName) });
  const { register, control, formState: { errors } } = form;
  const waSame = useWatch({ control, name: "waSame" });
  const lang = useWatch({ control, name: "lang" });

  useEffect(() => {
    registerNext(async () => {
      let ok = false;
      await form.handleSubmit((f) => {
        const p = toInput(f);
        if (data) {
          saveProfile(data.bid, data.business, p);
          patch({ business: { ...p, name: p.name || "My business" } });
        } else {
          onCreated(createBusiness(p));
        }
        ok = true;
      })();
      return ok && !!data; // a new business navigates itself
    });
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        <FormField label="Business name" error={errors.name?.message}>
          <Input placeholder="e.g. Sharma Dairy" autoComplete="organization" {...register("name")} />
        </FormField>
        <FormField label="Your name" error={errors.ownerName?.message}>
          <Input placeholder="e.g. Ramesh Sharma" autoComplete="name" {...register("ownerName")} />
        </FormField>
        <FormField label="Phone number" error={errors.phone?.message}>
          <Input inputMode="numeric" maxLength={10} placeholder="10-digit mobile" autoComplete="tel-national" {...register("phone")} />
        </FormField>
        <div className="flex items-center justify-between gap-4">
          <span className="text-body font-bold">WhatsApp number is the same as phone</span>
          <Controller control={control} name="waSame" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label="WhatsApp number is the same as phone" />} />
        </div>
        {!waSame && (
          <FormField label="WhatsApp number" error={errors.whatsapp?.message}>
            <Input inputMode="numeric" maxLength={10} placeholder="10-digit mobile" {...register("whatsapp")} />
          </FormField>
        )}
        <FormField
          label="UPI ID"
          error={errors.upiId?.message}
          hint="Use a free business UPI ID or merchant QR (PhonePe Business, Paytm for Business, BharatPe). Personal UPI IDs can have daily limits and may be flagged for frequent collections."
        >
          <Input placeholder="name@bank" autoCapitalize="none" autoCorrect="off" {...register("upiId")} />
        </FormField>
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold">Language</span>
          <Controller
            control={control}
            name="lang"
            render={({ field }) => (
              <ChipGroup label="Language">
                <Chip selected={field.value === "en"} onClick={() => field.onChange("en")}>English</Chip>
                <Chip selected={field.value === "hi"} onClick={() => field.onChange("hi")}>हिन्दी</Chip>
                <Chip selected={field.value === "mr"} onClick={() => field.onChange("mr")}>मराठी</Chip>
              </ChipGroup>
            )}
          />
          {lang !== "en" && (
            <p className="text-caption text-muted-foreground">Hindi and Marathi screens come later. Your choice is saved and the app stays in English for now.</p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold">Currency</span>
          <div className="flex h-12 items-center rounded-[10px] border-[1.5px] border-border bg-surface px-3.5 text-body">₹ Indian rupee</div>
        </div>
      </div>
      {!data && (
        <StepCard title="Just looking around?" hint="Makes a sample dairy with items, areas and 12 customers. You can delete it with one tap.">
          <Button variant="outline" onClick={() => onSample(createDemoBusiness(form.getValues("ownerName").trim()))}>
            <FlaskConical aria-hidden />
            Try with sample data
          </Button>
        </StepCard>
      )}
    </div>
  );
}
