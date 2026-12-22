import { useTranslation } from "react-i18next";
import { AlertTriangle, History } from "lucide-react";
import { useState, type ReactNode } from "react";
import { BottomSheet } from "@/components/app/BottomSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Risky, hard-to-undo action (RS_m / RS_d): a warning, and the action button stays disabled until the word is typed.
 * Sheet on phones, dialog from tablet up.
 */
export function TypedConfirmSheet({
  open,
  onOpenChange,
  title,
  lead,
  body,
  word,
  actionLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  lead: ReactNode;
  body?: ReactNode;
  word: string;
  actionLabel: string;
  onConfirm: () => void;
}) {
  const { t } = useTranslation(["shared", "common"]);
  const [typed, setTyped] = useState("");
  const ok = typed.trim().toUpperCase() === word.toUpperCase();
  const close = (o: boolean) => {
    if (!o) setTyped("");
    onOpenChange(o);
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={close}
      title={title}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => close(false)}>{t("common:cancel")}</Button>
          <Button
            className="bg-danger-solid text-on-danger hover:bg-danger-solid/90"
            disabled={!ok}
            onClick={() => {
              setTyped("");
              onConfirm();
            }}
          >
            <History aria-hidden />
            {actionLabel}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 px-4 pb-2 md:px-0">
        <span className="flex size-11 items-center justify-center rounded-[12px] bg-danger-bg text-danger" aria-hidden>
          <AlertTriangle className="size-6" />
        </span>
        <p className="text-body font-semibold">{lead}</p>
        {body && <div className="text-caption text-muted-foreground">{body}</div>}
        <label className="flex flex-col gap-1.5 text-label font-semibold text-muted-foreground">
          {t("confirm.typeWord", { word })}
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        </label>
      </div>
    </BottomSheet>
  );
}
