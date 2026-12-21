import { registerSW } from "virtual:pwa-register";
import { toast } from "sonner";

/** Registers the service worker; offers a reload when a new version is waiting. */
export function setupPwa() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  const update = registerSW({
    onNeedRefresh() {
      toast("A new version is ready", {
        duration: Infinity,
        action: { label: "Reload", onClick: () => void update(true) },
      });
    },
  });
}
