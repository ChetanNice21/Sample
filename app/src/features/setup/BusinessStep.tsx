import { zodResolver } from "@hookform/resolvers/zod";
import { FlaskConical } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { LanguageChips } from "@/components/app/LanguageChips";
import { FormField } from "@/components/app/FormField";
import { Toggle } from "@/components/app/Toggle";
import i18n, { currentLang } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StepCard } from "./WizardLayout";
import { createBusiness, createDemoBusiness, saveProfile, type ProfileInput, type SetupData } from "./data";
import type { SetupPatch } from "./steps";

// Messages are functions so they are read in the current language each time the form is checked.
const phone = z.string().regex(/^$|^[6-9]\d{9}$/, { error: () => i18n.t("setup:errPhone") });
const max80 = { error: () => i18n.t("setup:errMax80") };

const profileSchema = z.object({
  name: z.string().trim().max(80, max80),
  ownerName: z.string().trim().max(80, max80),
  phone,
  waSame: z.boolean(),
  whatsapp: phone,
  upiId: z.string().trim().regex(/^$|^[\w.-]{2,}@[a-zA-Z]{2,}$/, { error: () => i18n.t("setup:errUpi") }),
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
    lang: b?.lang ?? currentLang(),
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
  const { t } = useTranslation("setup");
  const form = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: defaultsFrom(data?.business ?? null, userName) });
  const { register, control, formState: { errors } } = form;
  const waSame = useWatch({ control, name: "waSame" });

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
        <FormField label={t("bizName")} error={errors.name?.message}>
          <Input placeholder={t("bizNamePh")} autoComplete="organization" {...register("name")} />
        </FormField>
        <FormField label={t("yourName")} error={errors.ownerName?.message}>
          <Input placeholder={t("yourNamePh")} autoComplete="name" {...register("ownerName")} />
        </FormField>
        <FormField label={t("phoneNumber")} error={errors.phone?.message}>
          <Input inputMode="numeric" maxLength={10} placeholder={t("phonePh")} autoComplete="tel-national" {...register("phone")} />
        </FormField>
        <div className="flex items-center justify-between gap-4">
          <span className="text-body font-bold">{t("waSame")}</span>
          <Controller control={control} name="waSame" render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} label={t("waSame")} />} />
        </div>
        {!waSame && (
          <FormField label={t("waNumber")} error={errors.whatsapp?.message}>
            <Input inputMode="numeric" maxLength={10} placeholder={t("phonePh")} {...register("whatsapp")} />
          </FormField>
        )}
        <FormField
          label={t("upiId")}
          error={errors.upiId?.message}
          hint={t("upiHint")}
        >
          <Input placeholder="name@bank" autoCapitalize="none" autoCorrect="off" {...register("upiId")} />
        </FormField>
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold">{t("billLanguage")}</span>
          <Controller
            control={control}
            name="lang"
            render={({ field }) => <LanguageChips value={field.value} onChange={field.onChange} label={t("billLanguage")} />}
          />
          <p className="text-caption text-muted-foreground">{t("billLanguageHint")}</p>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold">{t("currency")}</span>
          <div className="flex min-h-12 items-center rounded-[10px] border-[1.5px] border-border bg-surface px-3.5 text-body">{t("rupee")}</div>
        </div>
      </div>
      {!data && (
        <StepCard title={t("lookingTitle")} hint={t("lookingHint")}>
          <Button variant="outline" onClick={() => onSample(createDemoBusiness(form.getValues("ownerName").trim()))}>
            <FlaskConical aria-hidden />
            {t("trySample")}
          </Button>
        </StepCard>
      )}
    </div>
  );
}
