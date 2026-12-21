# DoorDelee progress

Read this first in every new session, along with CLAUDE.md and docs/PLAN.md. Last updated 2026-12-21 (after Prompt 2 Steps 1–2).

## 1. Decisions so far
| Decision | Why |
|---|---|
| Owner nav uses the design's 5 tabs: Today · Customers · Billing · Offers · Settings. On mobile, Dashboard is behind a header icon; on desktop it has its own sidebar entry. Offers stays hidden until Phase 2. | The newest design (TD_m) shows it. The user chose it over the brief's 4 tabs. |
| Extra non-UI deps allowed: react-router, qrcode, SheetJS xlsx, i18next (all pinned). | The fixed stack has no routing, QR, Excel or translation support. |
| Bill PDFs use print CSS, with no PDF library. | User choice; it keeps the bundle small. |
| Phase 1 runs on the Firebase Emulator Suite only, with a demo- project ID. | No real Firebase project yet. Connect one at deploy time. |
| The broken PNGs (TD_m, Dashboard, LogoM, AR_d) were re-rendered from their HTML with headless Chrome. | Their exports were blank. The originals are in design/_incoming (gitignored). |
| "Add custom field" on items is hidden in Phases 1 and 2. Phase 3 adds "optional extra fields per item (for example brand or fat %)". | It was a design idea that is not in the brief (user answer). |
| A customer is auto-linked by phone only when the phone is OTP-verified. Otherwise the owner approves a join request, or the customer uses the invite link or 6-digit code. Never link by an unverified phone. | With Google sign-in, an unverified phone could expose someone else's bills (user answer). |
| Tap a row = delivered; swipe left = Not delivered; long-press or ⋯ = exception sheet (partial, reason, extra). "Mark all in society" sits in the society ⋯ menu with a confirm. "Skipped today" and the item filter are kept. | Design wins for looks, brief wins for behaviour (PLAN §7). |
| A note is required when the not-delivered reason is "Other". | Shown in the design (SR_m); a small addition. |
| Money is an integer number of paise in an append-only ledger. The balance is always calculated, never stored. Ledger IDs are deterministic. | Brief rule; idempotent offline replays. |
| Customer order changes, skips and pauses go through callable functions that check the cutoff using server time. | The cutoff must be enforced on the server. |
| Staff never read `customers`: the names and flats they need are copied onto delivery docs. | Staff isolation (no dues, rates or phone data). |
| Opening dues create `openingDue` ledger entries in Phase 1. The full ledger UI comes in Phase 2. | Add customer already takes opening dues. |
| TypeScript 6.0.3, not 7. | typescript-eslint 8.76 supports only TS < 6.1. |
| shadcn style `base-nova` on `@base-ui/react`; the drawer is Vaul (not Base UI's drawer); no next-themes (own `lib/theme.ts`). | Fixed stack in CLAUDE.md. |
| Scalability: one record per delivery; per-vendor `businesses/{bid}/dailySummaries/{date}` (function-written, owner-read) feed totals. No running totals in shared docs. Lists paginate; live listeners only on today's data. Backup and bill generation will be per-vendor queued jobs. | User rules, 2026-12-21. |
| Customer↔vendor link lives at `users/{uid}/links/{bid}` (function-written). On link, functions stamp `customerUid` on that customer's existing records (paginated). | Customers read only docs with their uid; collection-group queries filter by it. |
| Join: `checkJoinCode` works before sign-in (rate-limited per IP) so X1 can show the vendor name; `redeemJoinCode` needs sign-in (per uid). Business-wide codes replace the previous one; staff codes expire in 7 days. | X1 shows the vendor before the sign-in buttons. |
| Staff marks store client `markedAt` (rules allow past, not > 10 min future), so offline marks keep the real time. | "Who and when" must survive late sync. |
| `tz` (and cutoff) must also be copied to `public/profile` in Step 3: staff and customers cannot read the business doc. | Rules keep the business doc owner-only. |

## 2. Done
| Step | Commit |
|---|---|
| Prompt 1: design study, DESIGN_INDEX, TOKENS, PLAN, PNG re-renders, git init | 04aaa97 |
| Prompt 1 follow-up: decisions on custom fields and phone auto-link in PLAN.md | 4919546 |
| This progress file | 3707d0b |
| CLAUDE.md: read PROGRESS.md at session start | dcb1e87 |
| P2 Step 1: workspaces, tokens, shadcn (Base UI) restyled, components/app wrappers, /design-system, brand config, PWA (injectManifest), Firebase client with persistent cache + emulators | 3c9e408 |
| P2 Step 2: Welcome, Google + phone OTP, join by code/link (X1), switch role/business, functions (join codes, syncProfile auto-link by verified phone), Firestore + Storage rules, rules tests | f8d0f92 |

Commands: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test` (shared unit tests), `npm run test:rules`, `npm run emulators`, `npm run icons -w app` (regenerate PWA icons from assets/brand).

## 3. Next
1. **Install Java 21+** (`brew install openjdk@21`), then run `npm run test:rules` and fix any rule failures. The rules tests were written and type-checked but have **never run** (no Java on this Mac). Watch the staff `where("areaId", "in", …)` query test in particular.
2. `/clear`, `/model sonnet`, then: **Execute Prompt 2, Step 3.** The wizard must write `businesses/{bid}` + `members/{uid}` (role owner) in one batch, and `public/profile` with name, upiId, tz, cutoff. Continue one step per session (PLAN.md §8).

## 4. Unfinished, known issues, check later
- **Rules tests not run** (see Next 1). Also X1 with a real code and the phone OTP flow were not tried end to end (need the Firestore emulator).
- **shadcn CLI:** `init` hangs on an interactive prompt; components.json was written by hand. `shadcn add` (run with stdin closed) resolved `cn` to an npm package called `cn`: after any `add`, check imports use `@/lib/utils` and remove stray deps.
- **Not installed yet** (pin when first needed): recharts, @tanstack/react-table (v9 is a new major), qrcode, xlsx, i18next.
- **Design vs brief (Step 2):** Welcome's language chips (Phase 3) and "Try with sample data" (not in the brief) are hidden. "I deliver" = owner; staff arrive only by staff invite. Conflicts for you to confirm: should "Try with sample data" exist at all?
- **Join requests:** Google users with an unverified phone are not auto-linked; the D5 join-request flow is still to build (Step 7, with D5).
- **Functions deploy:** functions import nothing from `shared` yet. Before using shared code there, bundle functions (or publish shared) because Cloud Build installs the functions folder alone.
- **Precache** is ~1.9 MB (Firebase SDK). Check route-level splitting at Step 8 / Lighthouse.
- **Firebase Messaging:** `getToken` is deprecated in favour of `register()`/`onRegistered`. Check the current API at Phase 2 Step 6.
- **iOS:** test sign-in (popup or redirect), Firestore persistence and web push on a real iPhone, as an installed PWA on iOS 16.4 or later.
- **Bad mock data:** the design has inconsistent numbers (C2 vs BC_m, 29 billed days on 21 Dec). Use the layout only, never as logic.
- **Missing design:** wing dropdown on X1. No board exists for desktop staff reason, dashboard desktop or wizard desktop steps other than IT_d, AR_d and AC_d; use the desktop shell.
- **Git:** this is a new local repo with no remote yet, and commits so far are on the default branch.
- **Later hardening:** add App Check and rate limits on join codes (Phase 3).

## 5. Setup outside the code
- **Firebase:** no project created yet. Phase 1 uses emulators only.
- **.env:** not created yet. When a real project exists, add these names (values stay out of git): VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_VAPID_KEY, VITE_USE_EMULATORS.
- **Tools on this machine:** Node 26.11.1 via nvm. No Java (the Firestore emulator needs 21+). Screenshots: `npx playwright@1.66.1 screenshot --channel chrome --viewport-size=390,844 <url> <file>` (headless Chrome alone cannot go below ~500 px wide).
