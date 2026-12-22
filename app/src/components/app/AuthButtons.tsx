import { useTranslation } from "react-i18next";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { features } from "@/config/features";

/**
 * "Continue with Google" (primary) and "Use phone number and OTP" (outline), as on Welcome and X1.
 * The phone button shows only when VITE_ENABLE_PHONE_AUTH=true.
 */
export function AuthButtons({
  onGoogle,
  onPhone,
  busy,
}: {
  onGoogle: () => void;
  onPhone: () => void;
  busy?: boolean;
}) {
  const { t } = useTranslation("shared");
  return (
    <div className="flex flex-col gap-3">
      <Button size="lg" block onClick={onGoogle} disabled={busy}>
        <span aria-hidden className="grid size-6 place-items-center rounded-full bg-surface text-[15px] font-bold text-primary">
          G
        </span>
        {t("auth.google")}
      </Button>
      {features.phoneAuth && (
      <Button size="lg" variant="outline" block onClick={onPhone} disabled={busy} className="bg-surface">
        <Phone />
        {t("auth.phone")}
      </Button>
      )}
    </div>
  );
}
