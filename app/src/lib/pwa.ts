import i18n from "i18next";
import { registerSW } from "virtual:pwa-register";
import { toast } from "sonner";
import { recoverFromStaleChunks } from "./stale-chunk";

/** Registers the service worker; offers a reload when a new version is waiting. */
export function setupPwa() {
  if (import.meta.env.DEV) return;
  recoverFromStaleChunks();
  if (!("serviceWorker" in navigator)) return;
  const update = registerSW({
    onNeedRefresh() {
      toast(i18n.t("shared:pwa.newVersion"), {
        duration: Infinity,
        action: { label: i18n.t("shared:actions.reload"), onClick: () => void update(true) },
      });
    },
  });
}
