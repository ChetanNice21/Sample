# DoorDelee progress

> **Skipped or switched off:** see [docs/LATER.md](LATER.md) (what, why, when, how for each item).

> **BLOCKER: security rules tests have never run. They must pass before any real users.**
> They run in GitHub Actions (`.github/workflows/rules-tests.yml`) once the repo has a GitHub remote. Check first, in this order:
> 1. **Staff route query:** `where("areaId", "in", areaIds)` against the rule `resource.data.areaId in staffAreas(bid)` (tests/rules/firestore.test.ts, "reads deliveries in assigned areas only"). If the rules engine rejects the `in` query, Today must query one area at a time with `==`.
> 2. The join flow tests ("join codes (Firestore only…)", "join requests and owner approval"): they rely on `getAfter()` in batches and a `get()` of the code inside the request rule.
> 3. The rest of tests/rules/firestore.test.ts and storage.test.ts.

> **Rules publishing:** the user publishes `firestore.rules` by pasting it into the Firebase console (Firestore > Rules). No Firebase CLI login, ever: never ask for `firebase login` or `npm run deploy:rules`. `firestore.rules` in git stays the source of truth. **Whenever firestore.rules changes, say so clearly in the reply** so the user can paste and publish it again. The same goes for indexes (created by hand under Firestore > Indexes, from `firestore.indexes.json`).

Read this first in every new session, along with CLAUDE.md and docs/PLAN.md. Last updated 2026-12-21 (after Prompt 2 Steps 1–5).

## 1. Decisions so far
| Decision | Why |
|---|---|
| Owner nav uses the design's 5 tabs: Today · Customers · Billing · Offers · Settings. On mobile, Dashboard is behind a header icon; on desktop it has its own sidebar entry. Offers stays hidden until Phase 2. | The newest design (TD_m) shows it. The user chose it over the brief's 4 tabs. |
| Extra non-UI deps allowed: react-router, qrcode, SheetJS xlsx, i18next (all pinned). | The fixed stack has no routing, QR, Excel or translation support. |
| Bill PDFs use print CSS, with no PDF library. | User choice; it keeps the bundle small. |
| ~~Phase 1 runs on the emulators only~~ Replaced: dev uses the real project `doordelee` (see below). | Superseded 2026-12-21. |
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
| Step 4 adds a small **pending join requests** list for owners (approve or decline), on the Customers screen. D5 replaces it in Step 7. | Nobody can join until an owner can approve (user decision 2026-12-21). |
| A join code doc carries `businessName` and an `areas` snapshot for the join form; the business doc points at its current codes in `joinCodes.customer` / `joinCodes.staff`. | Joiners cannot read areas or the business doc. |
| No Java on the dev Mac, ever (do not ask). Dev uses a real Firebase **dev project** for Auth, Firestore (and Storage later); emulators only for Functions and Hosting. Rules tests run only in GitHub Actions. | User decision 2026-12-21. Auth is real too because a real Firestore rejects Auth-emulator tokens (user chose this). |
| Phone OTP sign-in is off behind `VITE_ENABLE_PHONE_AUTH` (default false): the phone buttons and sheets are hidden on Welcome and Join. The OTP code, `syncProfile` and the verified-phone auto-link rules stay in place, unused. Google is the only sign-in for now. | User decision 2026-12-21. |
| "Try with sample data" is kept (brief §4). Step 3 builds it: a clearly labelled demo vendor, one-tap delete, excluded from real totals and backups. | User decision 2026-12-21. I had wrongly listed it as not in the brief. |
| `tz` (and cutoff) must also be copied to `public/profile` in Step 3: staff and customers cannot read the business doc. | Rules keep the business doc owner-only. |
| **Wizard saves as it goes** (Step 3). Step 1's Next creates the business + owner member in one batch (then `public/profile` in a second batch, because rules read the business doc as it was before a batch). Later steps write items, rates, areas, delivery settings straight to Firestore. Writes are not awaited (offline-first); a failure shows a toast. `businesses/{bid}.setupStep` / `setupDone` let an unfinished wizard resume. Routes: `/o/setup` (step 1, no business yet) and `/o/:bid/setup/:step`. | Resumable, offline-safe, and steps can be edited from Review. |
| A changed rate is a **new** `rates` doc (effectiveFrom = today); the latest `effectiveFrom` wins, ties by `createdAt`. Pack size labels are free text ("500 ml"); `qty` is parsed into the item's unit (`parsePackQty` in shared). Rates are paise. Custom units live on the business doc (`customUnits`). | Rates are create-only (history), the design uses free-text pack sizes. |
| Delivery settings live on the business doc as `delivery` {days (ISO 1=Mon..7=Sun), shifts, cutoffMin, cutoffApplies}; `tz`, `cutoffMin`, `cutoffApplies` are mirrored on `public/profile`. | Staff and customers cannot read the business doc. |
| **Sample data**: Step 1 has "Try with sample data" (not on Welcome: it needs sign-in first). It makes a business with `demo: true` (also on the owner's member doc), 3 items, 2 areas, 12 customers, 12 plans (`schedule: {kind:"daily"}`). `deleteDemoBusiness` deletes the tree page by page. **firestore.rules changed:** only a `demo: true` business can be deleted (all its subcollections too, ledger and rates included); `demo` can never be changed on update. | LATER item 10 done. |
| Staff invites from the wizard are saved on the business doc as `staffInvites[{id,name,phone,areaIds}]`. There is one shared staff code per business (`createJoinCode` replaces the previous one), so all helpers invited within 7 days use the same link. Applying `areaIds` when the owner approves a staff request is Step 4's job. | Rules only allow business-wide staff codes. |
| Route order is set with up/down buttons, not drag. | No drag-and-drop library in the fixed stack; buttons are also accessible. |

## 2. Done
| Step | Commit |
|---|---|
| Prompt 1: design study, DESIGN_INDEX, TOKENS, PLAN, PNG re-renders, git init | 04aaa97 |
| Prompt 1 follow-up: decisions on custom fields and phone auto-link in PLAN.md | 4919546 |
| This progress file | 3707d0b |
| CLAUDE.md: read PROGRESS.md at session start | dcb1e87 |
| P2 Step 1: workspaces, tokens, shadcn (Base UI) restyled, components/app wrappers, /design-system, brand config, PWA (injectManifest), Firebase client with persistent cache + emulators | 3c9e408 |
| P2 Step 2: Welcome, Google + phone OTP, join by code/link (X1), switch role/business, functions (join codes, syncProfile auto-link by verified phone), Firestore + Storage rules, rules tests | f8d0f92 |
| P2 Step 3: setup wizard W1–W7 (mobile + desktop), custom unit sheet, sample data (create + delete), owner Today placeholder with demo banner, rules change for demo delete | 16ab115 |
| P2 Step 4: owner shell (tabs/sidebar), Customers list, add/edit customer (flat + house), customer detail, plan + opening dues, join requests (customer and staff) | 7719a57 |
| P2 Step 5: owner Today (mobile list + desktop table/panel), staff route view, marks with undo, reasons, partial, extras, mark all, live sync indicator, day sheet + daily summary snapshot; rules: owner writes dailySummaries | (this commit) |

Commands: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test` (shared unit tests), `npm run test:rules` (CI only), `npm run emulators`, `npm run icons -w app` (regenerate PWA icons from assets/brand).

## 3. Next
1. **You, now:** paste the updated `firestore.rules` into the console and publish it. It has **two changes** since the last paste: Step 3 (sample businesses can be deleted) and Step 5 (the owner can write `dailySummaries`). No index changes: every query is single or multi-equality.
2. Still open: `members.uid` index exemption, finish the dev project (§5), push to GitHub so rules tests run. **Check BLOCKER item 1 now**: staff Today runs one `date == && areaId ==` query per assigned area (not `in`).
3. `/clear`, `/model sonnet`, then: **Execute Prompt 2, Step 6 (customer app)**. One step per session.
4. **Step 6 notes:** delivery docs are `deliveries/{date}_{customerId}` with `lines` (planned `qty`, `delivered` null = as planned), `extras`, `status`, `reason`, `markedBy`, `markedAt`. Today's sheet is built by the owner's device from plans (`buildSheet` in `features/today/data.ts`, create-missing-only). Customer changes and skips must update (or pre-empt) that doc: a skip sets `status: "skipped"`, a changed quantity edits `lines[].qty`/`packs` (the owner client builds tomorrow's sheet after the cutoff, so decide the cutoff rule in rules, LATER item 8). The customer reads deliveries by `customerUid`.

## 4. Unfinished, known issues, check later
- **Rules tests not run** (see BLOCKER). X1 with a real code has not been tried end to end; do it once the dev project exists.
- **shadcn CLI:** `init` hangs on an interactive prompt; components.json was written by hand. `shadcn add` (run with stdin closed) resolved `cn` to an npm package called `cn`: after any `add`, check imports use `@/lib/utils` and remove stray deps.
- **Design vs brief (Steps 2–3):** Welcome's language chips are hidden until Phase 3. "I deliver" = owner; staff arrive only by staff invite. W1 shows Hindi and Marathi chips; the choice is saved but the UI stays English (hint shown). "Add custom field" is hidden on items. Day-specific rates (newspaper Sunday price) are in the brief but not in the wizard design: they belong to Phase 2 Step 1 (PLAN §6). Wizard step 5 (Customers) has no PNG: it shows the join code and a note.
- **Step 3 not tried end to end:** the wizard and sample data were checked only as screens (mobile 390 and desktop 1440, with sample data in a throwaway preview). A real run needs a signed-in session against the dev project; try: create business, pick items, add areas, finish, then "Try with sample data" and "Delete sample data".
- **Step 5 not tried end to end** (needs a signed-in session on the dev project, a business with customers that have plans, and a second account joined as staff). Only the row/table/hero visuals were checked as screens. Try: open Today (sheet builds), tap, swipe, long-press, mark all, go offline and mark (watch "N changes waiting to sync"), staff sign-in with an assigned route.
- **Step 5 limits:** Today listens to the whole day, capped at 1000 deliveries (notice shown); rows show 40 per society with "Show more". The sheet is built only when the day has no docs or on "Refresh sheet" (create-missing-only, so marks are never overwritten); tomorrow's sheet is also built after the cutoff time. `dailySummaries/{date}` is a derived snapshot rewritten by the owner's device (4 s after changes settle, never incremented). Partial qty and extras are owner-only (staff rules allow only status fields). Staff desktop has no sidebar (centered column). Delivered-by names come from `members`; staff see "You" or "the owner". Desktop detail panel shows from 1400 px wide. "Take over a staff route" and the "Columns" picker are not built. Skipped docs only appear once Step 6 creates them.
- **Step 4 not tried end to end** (needs a signed-in session on the dev project; only the add-customer form was checked as a screen, mobile and desktop). Try: add flat and house customers, duplicate warning, change plan, add due, join a second account with the code and approve it (customer and staff).
- **Step 4 limits:** the list reads up to 2000 ledger and plan docs to show dues and plans (Phase 1 only; replace with dailySummaries/functions later). The customer list has no WhatsApp bill button (Step 7), no Paused chip or Pause action (Phase 2), no delivery calendar (Step 5), no Import tab (Phase 3). "Remove" hides a customer (`status: "removed"`) and keeps the ledger. Mobile has no Dashboard icon yet (desktop sidebar only). Staff join requests are matched to wizard invites by name; no match = no routes assigned.
- **Join flow follow-ups:**
  - Step 3 must call `refreshJoinCodeAreas` whenever areas change, and create the first customer code (`createJoinCode`) on W7.
  - Owner approval list: Step 4 (see Next 4).
- **Demo vendor:** `demo: true` on the business and its owner member doc. Dashboards, bill runs and backups must skip it (Steps 5, 7 and Phase 2). Deleting it from the client works (rules allow it only for demo businesses).
- **Without Functions in Phase 1:** daily totals, the customer cutoff and tomorrow's sheet need client/rules versions (LATER.md items 7–9). Step 6 must design the cutoff rule.
- **Bad mock data:** the design has inconsistent numbers (C2 vs BC_m, 29 billed days on 21 Dec). Use the layout only, never as logic.
- **Missing design:** wing dropdown on X1. No board exists for desktop staff reason, dashboard desktop or wizard desktop steps other than IT_d, AR_d and AC_d; use the desktop shell.
- **Git:** this is a new local repo with no remote yet, and commits so far are on the default branch.
- **Phone OTP:** re-enable before wider launch (needs SMS costs and the Blaze plan check). Details: LATER.md item 5.
- Everything else skipped (functions, rate limits, storage, push, hosting, languages, bundle size, iOS test…): LATER.md.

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
