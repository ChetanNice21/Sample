import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

/** Brief breakpoints: phone < 768, tablet 768–1199, desktop ≥ 1200. */
export const useIsDesktop = () => useMediaQuery("(min-width: 1200px)");
export const useIsPhone = () => !useMediaQuery("(min-width: 768px)");
