/**
 * English text for the screens (every namespace except common, shared and auth, which the app shell bundles).
 * One chunk outside src/locales/, so the service worker precaches it (English must work offline); it downloads in
 * parallel with the first screen's code (routes.tsx) instead of making the first download bigger.
 */
export default import.meta.glob<{ default: Record<string, unknown> }>(["../locales/en/*.json", "!../locales/en/{common,shared,auth}.json"], {
  eager: true,
});
