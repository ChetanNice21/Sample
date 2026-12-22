# DoorDelee performance (Phase 3 Step 8, 2026-12-22)

Target: first screen under 2 seconds on a mid-range Android phone over 4G. Behaviour is unchanged; this is loading only.

## How it was measured
- `npm run build -w app`, then `npx vite preview` (port 4173) and Lighthouse 12.8.2 (`npx lighthouse`, performance only),
  3 runs per page, median shown. Script: run Lighthouse with `--only-categories=performance` on the URLs below.
- Two network profiles, both with Lighthouse's mobile emulation (Moto G Power screen, 4x CPU slowdown = mid-range Android):
  - **Slow 4G**: Lighthouse's default mobile preset (150 ms RTT, 1.6 Mbps). Harsh: close to a weak 4G signal or 3G.
  - **Typical 4G**: 60 ms RTT, 9 Mbps (`--throttling.rttMs=60 --throttling.throughputKbps=9000 --throttling.cpuSlowdownMultiplier=4`).
- Pages: `/welcome` (sign-in, the first screen of every new user), `/pay?pa=…` (public pay link from a WhatsApp bill),
  `/` (decides the home screen; signed out it ends on Welcome).
- Signed-in screens (Today) cannot be measured by Lighthouse (Google sign-in cannot be automated). They are compared by
  the code they download instead (below).

## Results

| Page, profile | Score | FCP | LCP | TBT | CLS | Speed Index | TTI | Downloaded |
|---|---|---|---|---|---|---|---|---|
| Welcome, slow 4G, before | 70 | 4.46 s | 5.17 s | 3 ms | 0.002 | 4.46 s | 5.48 s | 742 KB |
| Welcome, slow 4G, **after** | **88** | 2.71 s | 3.31 s | 0 ms | 0.002 | 2.71 s | 3.31 s | 426 KB |
| Pay link, slow 4G, before | 74 | 4.01 s | 4.56 s | 2 ms | 0.002 | 4.01 s | 4.97 s | 651 KB |
| Pay link, slow 4G, **after** | **82** | 3.02 s | 3.93 s | 0 ms | 0.002 | 3.02 s | 3.93 s | 479 KB |
| `/`, slow 4G, before | 74 | 3.47 s | 4.96 s | 0 ms | 0.002 | 3.47 s | 4.96 s | 548 KB |
| `/`, slow 4G, **after** | **77** | 3.85 s | 4.16 s | 2 ms | 0.002 | 3.85 s | 4.16 s | 373 KB |
| Welcome, typical 4G, before | 100 | 1.15 s | 1.33 s | 0 ms | 0.002 | 1.15 s | 1.33 s | 728 KB |
| Pay link, typical 4G, before | 100 | 1.05 s | 1.19 s | 0 ms | 0.001 | 1.05 s | 1.19 s | 637 KB |
| `/`, typical 4G, before | 99 | 1.44 s | 1.57 s | 0 ms | 0.002 | 1.44 s | 1.57 s | 534 KB |
| Welcome, typical 4G, **after** | **100** | 0.80 s | 0.99 s | 0 ms | 0.002 | 0.80 s | 0.99 s | 426 KB |
| Pay link, typical 4G, **after** | **100** | 0.88 s | 1.15 s | 0 ms | 0.002 | 0.88 s | 1.15 s | 479 KB |
| `/`, typical 4G, **after** | **100** | 1.29 s | 1.39 s | 0 ms | 0.002 | 1.29 s | 1.39 s | 373 KB |

"Downloaded" includes Google's sign-in helper files (about 135 KB from apis.google.com and firebaseapp.com) that Firebase
Auth loads in the background; they are not on the path to the first paint.

**Target:** met on typical 4G (largest paint 1.0 to 1.4 s; it was 1.2 to 1.6 s before, so on a good connection the gain is
small, about 0.2 to 0.3 s; the gain is large on weak connections). On Lighthouse's slow-4G preset the first paint is 2.7 to 3.9 s:
React, the router and i18next alone are 117 KB gzip, which takes about 0.6 s at 1.6 Mbps before anything can render.
Going lower would mean a different UI stack (CLAUDE.md fixes it), or server-side rendering (not on the free plan).

## Bundle (gzip)

| Chunk | Before | After | Loaded when |
|---|---|---|---|
| Entry (`index-*.js`) | 401 KB (everything below in one file) | 24 KB | first screen |
| `react-vendor` (React, router, i18next) | (in entry) | 117 KB | first screen; same file across releases |
| `firebase-auth` | (in entry) | 47 KB | after the first paint (signed-out public screens) or at once |
| `firestore` | (in entry) | 174 KB | only once someone is signed in (or a screen that reads data opens) |
| English text for the screens (`en-rest`) | (in entry) | 33 KB | with the first screen that needs it, in parallel |
| CSS | 10.7 KB | 10.7 KB | first screen |
| Excel (`xlsx`) | 159 KB | 159 KB | only on import, export or backup |

Signed-in owner opening Today, total code: 542 KB gzip before, 561 KB after (about the same). Before, a 368 KB file had to
arrive and run before anything else started; now the 141 KB shell renders and Firestore, Auth and the Today code download
at the same time (a device that was signed in last time starts Firestore straight away). After the first visit everything
comes from the service worker cache, so repeat opens do not wait for the network at all.

## What changed
1. **Firebase out of the first download.** `lib/firebase-app.ts` (app + Auth) and `lib/firebase.ts` (Firestore, with the
   same persistent multi-tab offline cache) are separate. `lib/auth.tsx` loads Auth with `import()`, and Firestore
   (`lib/auth-data.ts`: profile, memberships, links listeners) only when a user is signed in. A local hint
   (`dd.signedIn`, `lib/auth-hint.ts`) lets a device that was signed in last time start both downloads at once; it only
   affects what downloads early, never who is signed in. Signed-out public screens (Welcome, Pay, and `/` with no hint)
   start Auth after the first paint. Cloud Functions code loads only when the flag is on; Storage was never used and is
   no longer initialised.
2. **Welcome and Join no longer pull Firestore or the phone sign-in sheet.** `homePath` moved to `lib/home-path.ts`;
   `auth-actions.ts` imports Firestore only inside `rememberRole`; Welcome loads the sign-in helpers on tap (already in
   memory by then); the phone OTP sheet (off) is lazy (`LazyPhoneSignInSheet`).
3. **English text split.** The shell bundles `common`, `shared`, `auth`; the rest is one chunk (`i18n/en-rest.ts`, still
   precached) that each screen waits for together with its own code (`routes.tsx` `lazy`), so no screen shows raw keys.
   English no longer waits for a date-locale import before the first render.
4. **Fonts.** The Devanagari faces now carry a `unicode-range` (`styles/fonts-devanagari.css`; fontsource's per-subset
   files omit it). Before, Chrome downloaded Baloo 2 Devanagari (65 KB) for English text because it tries the
   last-declared face first. Noto Sans Devanagari tries the phone's own copy first (`local()`, Android ships it).
   All faces keep `font-display: swap`; no preloads (the Latin fonts are 13 to 19 KB and found with the CSS).
5. **Chunks.** `react-vendor`, `firebase-auth` and `firestore` groups (`vite.config.ts`, without pulling in their
   dependencies, which made screens depend on Firestore in a first try). Every route was already lazy. Lucide icons are
   named imports only (one small file per icon). Charts are plain SVG (Recharts is not used); the QR code library loads only with the screens that show a QR, and Excel
   only on import, export or backup; the PDF bill is print CSS (no library).
6. **Service worker** (`src/sw.ts`). Precache: the shell and every screen's code, English text, Latin fonts (about 0.9 MB
   transferred once per device, in the background after the first screen). It stays complete on purpose: after an update,
   Today, the staff route and the customer app must open offline without a prior online visit. Runtime, cache first with
   a size cap (files are content-hashed, so stale-while-revalidate would only re-download identical files): Hindi and
   Marathi text, Devanagari fonts, Excel code, the design-system page. Firestore traffic is untouched (the SDK caches it).
7. **Updates do not break an open tab.** The new worker still waits for "Reload" (unchanged). If another open tab of the
   old version then asks for a screen file the new release removed, it reloads once into the new version
   (`lib/stale-chunk.ts`; never offline, never twice within 30 s). Queued delivery marks survive the reload (Firestore
   keeps them in IndexedDB).

## Not done (and why)
- Motion (44 KB gzip, Today's swipe) could move to `LazyMotion`, saving about 10 KB: not worth the risk to the swipe.
- `sonner` (9 KB) stays in the shell: toasts raised before a lazy toaster mounts would be lost.
- No server-side rendering or HTML splash: not on the free plan, and a splash would only move the numbers, not the screen.
