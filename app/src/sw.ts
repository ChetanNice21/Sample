/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { CacheFirst } from "workbox-strategies";
import { NavigationRoute, registerRoute } from "workbox-routing";

declare const self: ServiceWorkerGlobalScope;

// App shell, fonts and icons are precached so the app opens with no network.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html"), { denylist: [/^\/__/] }));

// Hindi and Marathi texts and the Devanagari fonts (about 220 KB) are cached the first time they are used, so English
// users never download them and a user who has used Hindi or Marathi once gets them offline.
registerRoute(({ url }) => url.pathname.includes("/assets/locales/") || /devanagari.*\.woff2$/.test(url.pathname), new CacheFirst({ cacheName: "dd-locales-fonts" }));

self.addEventListener("message", (e) => {
  if (e.data?.type === "SKIP_WAITING") void self.skipWaiting();
});
clientsClaim();

// Phase 2: firebase/messaging/sw (FCM) is added to this same worker.
