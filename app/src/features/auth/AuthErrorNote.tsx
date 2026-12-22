import { CircleX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { offersGoogle, type AuthErrorKind } from "@/lib/email-auth";

/** A friendly error line; for "wrong password" and "email already used" it also offers Continue with Google. */
export function AuthErrorNote({ kind, onGoogle }: { kind: AuthErrorKind; onGoogle?: () => void }) {
  const { t } = useTranslation(["auth", "shared"]);
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-[10px] bg-danger-bg p-3 text-caption text-danger">
      <p className="flex items-start gap-1.5">
        <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{t(`auth:err.${kind}`)}</span>
      </p>
      {onGoogle && offersGoogle(kind) && (
        <Button type="button" variant="outline" block onClick={onGoogle} className="bg-surface">
          {t("shared:auth.google")}
        </Button>
      )}
    </div>
  );
}
