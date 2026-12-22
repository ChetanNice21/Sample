import i18n from "i18next";
import { Check, Undo2 } from "lucide-react";
import { toast } from "sonner";

/** The DS toast: "Mr. Nair marked delivered   ↶ Undo". */
export function undoToast(message: string, onUndo?: () => void) {
  return toast(message, {
    icon: <Check strokeWidth={3} />,
    duration: 5000,
    action: onUndo
      ? {
          label: (
            <span className="inline-flex items-center gap-1">
              <Undo2 className="size-4" aria-hidden />
              {i18n.t("shared:actions.undo")}
            </span>
          ),
          onClick: onUndo,
        }
      : undefined,
  });
}
