/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { CacheFirst } from "workbox-strategies";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare const self: ServiceWorkerGlobalScope;

/*
 * Caching (docs/PERFORMANCE.md):
 * - Precache: the app shell and the code of every screen, English text and Latin fonts (vite.config.ts globPatterns).
 *   Offline first: after an update the owner must be able to open Today, the staff route or the customer app with no
 *   network, so screen code cannot wait for a first online visit. It installs in the background after the first screen.
 * - Runtime, cache first (files are content-hashed, so a cached copy is never stale): Hindi and Marathi text, the
 *   Devanagari fonts, the Excel code and anything else under /assets/ that is not precached. Each cache keeps a bounded
 *   number of files so old releases do not pile up.
 * - Firestore traffic is not touched: the Firestore SDK has its own offline cache (IndexedDB).
 */
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html"), { denylist: [/^\/__/] }));

const sameOrigin = (url: URL) => url.origin === self.location.origin;

// Hindi and Marathi text and the Devanagari fonts (about 220 KB) are cached the first time they are used, so English
// users never download them and a user who has used Hindi or Marathi once gets them offline.
registerRoute(
  ({ url }) => sameOrigin(url) && (url.pathname.includes("/assets/locales/") || /devanagari.*\.woff2$/.test(url.pathname)),
  new CacheFirst({ cacheName: "dd-locales-fonts", plugins: [new ExpirationPlugin({ maxEntries: 80, purgeOnQuotaError: true })] }),
);

// Other hashed files left out of the precache (Excel code, the design-system reference page).
registerRoute(
  ({ url }) => sameOrigin(url) && url.pathname.startsWith("/assets/"),
  new CacheFirst({ cacheName: "dd-assets", plugins: [new ExpirationPlugin({ maxEntries: 40, purgeOnQuotaError: true })] }),
);

self.addEventListener("message", (e) => {
  if (e.data?.type === "SKIP_WAITING") void self.skipWaiting();
});
clientsClaim();

// Phase 2: firebase/messaging/sw (FCM) is added to this same worker.
