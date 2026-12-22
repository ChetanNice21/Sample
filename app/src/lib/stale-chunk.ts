/**
 * After an update, a tab still running the old version can ask for a screen chunk the new release removed (the new
 * service worker cleans old files out of its cache, and the server only has the new ones). Vite then fires
 * `vite:preloadError`; reloading loads the new version, whose files are all cached. Marks already made are safe: Firestore
 * keeps queued writes in IndexedDB across reloads.
 * No reload when offline (the error is real, not a stale tab) or when the tab already reloaded for this a moment ago,
 * so it can never loop.
 */
export const STALE_RELOAD_KEY = "dd.staleReloadAt";
export const STALE_RELOAD_GAP_MS = 30_000;

export function shouldReloadForStaleChunk(now: number, lastReloadAt: number | null, online: boolean): boolean {
  if (!online) return false;
  return lastReloadAt === null || !(now - lastReloadAt >= 0 && now - lastReloadAt < STALE_RELOAD_GAP_MS);
}

let reloading = false;
/** True once a reload for a stale chunk has started (screens keep their blank fallback until the page goes). */
export const isReloadingForStaleChunk = () => reloading;

/** Reloads the page if it is safe to (see above). Returns whether it did. */
export function tryStaleReload(): boolean {
  if (reloading) return true;
  let last: number | null = null;
  try {
    const v = Number(sessionStorage.getItem(STALE_RELOAD_KEY));
    last = Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    /* storage blocked */
  }
  const now = Date.now();
  if (!shouldReloadForStaleChunk(now, last, navigator.onLine)) return false;
  try {
    sessionStorage.setItem(STALE_RELOAD_KEY, String(now));
  } catch {
    return false; // cannot remember the reload, so do not risk a loop
  }
  reloading = true;
  location.reload();
  return true;
}

/** Vite's import helper reports failed chunk loads with this event (production only). */
export function recoverFromStaleChunks() {
  addEventListener("vite:preloadError", (event) => {
    if (tryStaleReload()) event.preventDefault();
  });
}
