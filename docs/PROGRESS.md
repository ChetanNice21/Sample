# DoorDelee progress

> **BLOCKER: security rules tests have never run. They must pass before any real users.**
> They run in GitHub Actions (`.github/workflows/rules-tests.yml`) once the repo has a GitHub remote. Check first, in this order:
> 1. **Staff route query:** `where("areaId", "in", areaIds)` against the rule `resource.data.areaId in staffAreas(bid)` (tests/rules/firestore.test.ts, "reads deliveries in assigned areas only"). If the rules engine rejects the `in` query, Today must query one area at a time with `==`.
> 2. The join flow tests ("join codes (Firestore only…)", "join requests and owner approval"): they rely on `getAfter()` in batches and a `get()` of the code inside the request rule.
> 3. The rest of tests/rules/firestore.test.ts and storage.test.ts.

> **Rules publishing:** the user publishes `firestore.rules` by pasting it into the Firebase console (Firestore > Rules). No Firebase CLI login, ever: never ask for `firebase login` or `npm run deploy:rules`. `firestore.rules` in git stays the source of truth. **Whenever firestore.rules changes, say so clearly in the reply** so the user can paste and publish it again. The same goes for indexes (created by hand under Firestore > Indexes, from `firestore.indexes.json`).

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
| **Phase 1 has no Cloud Functions.** Flag `VITE_ENABLE_FUNCTIONS` (default false) keeps `functions/` and the `syncProfile` call off. Profile: the client creates `users/{uid}` after sign-in (own record only, `phoneVerified` always false). Joining: any signed-in user can `get` `joinCodes/{code}` (never list); they write `businesses/{bid}/joinRequests/{uid}`; the owner approves in one batch (customer + request + `users/{uid}/links/{bid}`, or request + staff `members/{uid}`). On linking an existing customer, the owner client stamps `customerUid` on their history (ledger and bills allow only that one-time stamp). | User decision 2026-12-21 (no service-account key, no CLI login). |
| A join code doc carries `businessName` and an `areas` snapshot for the join form; the business doc points at its current codes in `joinCodes.customer` / `joinCodes.staff`. | Joiners cannot read areas or the business doc. |
| No Java on the dev Mac, ever (do not ask). Dev uses a real Firebase **dev project** for Auth, Firestore (and Storage later); emulators only for Functions and Hosting. Rules tests run only in GitHub Actions. | User decision 2026-12-21. Auth is real too because a real Firestore rejects Auth-emulator tokens (user chose this). |
| Phone OTP sign-in is off behind `VITE_ENABLE_PHONE_AUTH` (default false): the phone buttons and sheets are hidden on Welcome and Join. The OTP code, `syncProfile` and the verified-phone auto-link rules stay in place, unused. Google is the only sign-in for now. | User decision 2026-12-21. |
| "Try with sample data" is kept (brief §4). Step 3 builds it: a clearly labelled demo vendor, one-tap delete, excluded from real totals and backups. | User decision 2026-12-21. I had wrongly listed it as not in the brief. |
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

Commands: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test` (shared unit tests), `npm run test:rules` (CI only), `npm run emulators`, `npm run icons -w app` (regenerate PWA icons from assets/brand).

## 3. Next
1. **You:** finish the dev project `doordelee` (§5 steps 2–3), paste `firestore.rules` into the console and publish it, and add the single-field exemption under Firestore > Indexes > Single field: collection group `members`, field `uid`, ascending, collection group scope (sign-in needs it). The `customers.phone` exemption in `firestore.indexes.json` is only for the Phase 2 phone auto-link: skip it for now. The composite indexes can wait until the first query asks for them (the error message links to the console).
2. **You:** push the repo to GitHub so the rules-tests workflow runs (see BLOCKER). Fix any failures before Step 5 (Today) at the latest.
3. `/clear`, `/model sonnet`, then: **Execute Prompt 2, Step 3** (including "Try with sample data"). The wizard must write `businesses/{bid}` + `members/{uid}` (role owner) in one batch, and `public/profile` with name, upiId, tz, cutoff. Continue one step per session (PLAN.md §8).

## 4. Unfinished, known issues, check later
- **Rules tests not run** (see BLOCKER). X1 with a real code has not been tried end to end; do it once the dev project exists.
- **shadcn CLI:** `init` hangs on an interactive prompt; components.json was written by hand. `shadcn add` (run with stdin closed) resolved `cn` to an npm package called `cn`: after any `add`, check imports use `@/lib/utils` and remove stray deps.
- **Not installed yet** (pin when first needed): recharts, @tanstack/react-table (v9 is a new major), qrcode, xlsx, i18next.
- **Design vs brief (Step 2):** Welcome's language chips are hidden until Phase 3. "Try with sample data" is hidden until Step 3 builds it. "I deliver" = owner; staff arrive only by staff invite.
- **Join flow follow-ups:**
  - Step 3 must call `refreshJoinCodeAreas` whenever areas change, and create the first customer code (`createJoinCode`) on W7.
  - The owner needs an approval list before anyone can join. D5 is planned for Step 7; add a small pending-requests list earlier (Step 3/4) or joining stalls. `approveJoinRequest` / `rejectJoinRequest` live in `app/src/lib/join.ts`. A Firestore index for `joinRequests` (status, createdAt) may be needed then: say so when it is added.
  - X1 shows the vendor name only after sign-in (lookup needs sign-in). The design shows it before; that difference is deliberate.
  - No rate limit on code lookups without functions: 6-digit codes can be guessed. Revisit with App Check or functions in Phase 2/3.
  - When functions return (Phase 2), `functions/src/join.ts` writes an older joinCodes shape (no `businessName`/`areas`): reconcile it with `app/src/lib/join.ts` first.
- **Demo vendor (Step 3):** mark the business `demo: true`; dashboards, bill runs and backup jobs must skip demo businesses; delete = function that removes the whole business tree.
- **Functions deploy:** functions import nothing from `shared` yet. Before using shared code there, bundle functions (or publish shared) because Cloud Build installs the functions folder alone.
- **Precache** is ~1.9 MB (Firebase SDK). Check route-level splitting at Step 8 / Lighthouse.
- **Firebase Messaging:** `getToken` is deprecated in favour of `register()`/`onRegistered`. Check the current API at Phase 2 Step 6.
- **iOS:** test sign-in (popup or redirect), Firestore persistence and web push on a real iPhone, as an installed PWA on iOS 16.4 or later.
- **Bad mock data:** the design has inconsistent numbers (C2 vs BC_m, 29 billed days on 21 Dec). Use the layout only, never as logic.
- **Missing design:** wing dropdown on X1. No board exists for desktop staff reason, dashboard desktop or wizard desktop steps other than IT_d, AR_d and AC_d; use the desktop shell.
- **Git:** this is a new local repo with no remote yet, and commits so far are on the default branch.
- **Later hardening:** add App Check and rate limits on join codes (Phase 3).
- **Phone OTP:** re-enable before wider launch (needs SMS costs and the Blaze plan check). Set `VITE_ENABLE_PHONE_AUTH=true`, enable the Phone provider, add test numbers, then test sign-in and verified-phone auto-link end to end.

## 5. Setup outside the code
- **Firebase dev project: `doordelee`** (created 2026-12-21; web config in `.env`, alias `dev` in `.firebaserc`). Analytics config was left out on purpose. Before launch, create a separate production project so dev data never mixes with real users.
- **Dev project setup steps (console.firebase.google.com):**
  1. Add project, e.g. `doordelee-dev` (Analytics off). Spark (free) plan is enough for now.
  2. Build > Firestore Database > Create, **production mode**, location `asia-south1` (Mumbai). The location cannot be changed later.
  3. Build > Authentication > Get started. Enable **Google** only (phone sign-in is off for now). `localhost` is an authorised domain by default.
  4. Project settings > Your apps > add a **Web app** (no Hosting) and copy its config into `.env`.
  5. Storage: skip for now. New Storage buckets need the Blaze plan; needed only from Phase 2 (backups, offer images).
  6. Rules and indexes: pasted by hand in the console (see the note at the top). No CLI deploys.
  7. No Functions in Phase 1, so no emulator or credentials are needed for local work: `npm run dev` only.
- **.env (repo root; template in .env.example):** VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_ENABLE_FUNCTIONS=false, VITE_EMULATE_FUNCTIONS=true (used only when functions are on), VITE_ENABLE_PHONE_AUTH=false; VITE_FIREBASE_VAPID_KEY later (Phase 2).
- **Local run:** `npm run dev` (talks to the dev project directly). `npm run emulators` is for Phase 2, when functions return. With no `.env`, the app points everything at emulators (only useful for UI work such as /design-system).
- **GitHub:** no remote yet. The rules-tests workflow needs one (Java is on the runner; uses project `demo-doordelee`, no secrets).
- **Tools on this machine:** Node 26.11.1 via nvm. No Java by choice (rules tests run in CI only). Screenshots: `npx playwright@1.66.1 screenshot --channel chrome --viewport-size=390,844 <url> <file>` (headless Chrome alone cannot go below ~500 px wide).
