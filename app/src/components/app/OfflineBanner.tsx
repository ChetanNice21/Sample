import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Shown on every signed-in screen while the device has no network. Marks and changes still save on the device and sync later. */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 bg-warn-bg px-4 py-2 text-caption font-semibold text-warn">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      You are offline. What you save stays on this phone and syncs when you are back online.
    </div>
  );
}
