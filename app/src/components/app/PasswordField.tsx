import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";

/** Password input with a show/hide toggle. Put it inside FormField (it forwards id and aria props to the input). */
export function PasswordField(props: Omit<ComponentProps<typeof Input>, "type">) {
  const { t } = useTranslation("common");
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pr-12" />
      <button
        type="button"
        aria-label={shown ? t("hidePassword") : t("showPassword")}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-[10px] text-muted-foreground outline-none focus-visible:outline-3 focus-visible:outline-ring"
      >
        {shown ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
      </button>
    </div>
  );
}
