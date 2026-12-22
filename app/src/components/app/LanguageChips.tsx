import { LANGS, LANG_NAMES, type Lang } from "@doordelee/shared";
import { useTranslation } from "react-i18next";
import { Chip, ChipGroup } from "@/components/app/ChipGroup";
import { currentLang, setLanguage } from "@/i18n";

/** English / हिन्दी / मराठी chips. With `value` and `onChange` it only picks (e.g. the business bill language); without them it switches the whole app. */
export function LanguageChips({ value, onChange, label }: { value?: Lang; onChange?: (l: Lang) => void; label?: string }) {
  const { t } = useTranslation();
  const active = value ?? currentLang();
  return (
    <ChipGroup label={label ?? t("language")}>
      {LANGS.map((l) => (
        <Chip key={l} selected={active === l} onClick={() => (onChange ? onChange(l) : void setLanguage(l))}>
          <span lang={l}>{LANG_NAMES[l]}</span>
        </Chip>
      ))}
    </ChipGroup>
  );
}
