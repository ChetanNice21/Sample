# DoorDelee

Recurring-delivery tracker (milk, newspaper, ghee and more) for small vendors, their helpers and their customers.
Installable PWA and responsive web app (390 px phone, 1440 px desktop, light and dark).
Product spec: `docs/PRODUCT_BRIEF.md`. Plan: `docs/PLAN.md`. Progress and known issues: `docs/PROGRESS.md`. Skipped items: `docs/LATER.md`.
Runs entirely on Firebase's free Spark plan: what that gives up is in `docs/PAID_FEATURES.md`, read and write budget in `docs/FREE_PLAN_BUDGET.md`.

## Status
Phase 1 (setup, Today, customers, customer app, dashboard) and Phase 2 (ledger billing and dues, month close, UPI payments with
"I have paid", bills and sending, schedules, holidays, plan changes, Not received, offers and in-app notifications, backup and
restore to the owner's Google Drive) are built. Phase 2 was reviewed in Step 8. Not yet done before real users: security rules
tests in CI, a production Firebase project, a join-code guessing limit (see `docs/LATER.md`, "Must do before real users").

## Stack
Vite, React, TypeScript, Tailwind, shadcn/ui (Base UI), Motion, Lucide, TanStack Table, Sonner, Vaul, react-hook-form + zod, date-fns, vite-plugin-pwa.
Backend: Firebase (Google sign-in, Firestore with persistent offline cache). Cloud Functions exist in `functions/` but are switched off (free plan); money, month close and backups run on the owner's device, guarded by the security rules.

## Layout
- `app/` the web app. `shared/` pure domain code (money, rates, schedules, bills) used by the app and tested with Vitest.
- `functions/` Cloud Functions (off). `tests/rules/` security rules tests (CI only). `design/` boards (PNG = source of truth).

## Setup
1. Node 26 (nvm) and `npm install` at the repo root.
2. Create a Firebase project (Firestore in `asia-south1`, production mode; Authentication with **Google** only). Steps: `docs/PROGRESS.md` section 5.
3. Copy `.env.example` to `.env` and fill the web app config. Keep `VITE_ENABLE_FUNCTIONS=false` and `VITE_ENABLE_PHONE_AUTH=false`. Never commit `.env`.
4. Paste `firestore.rules` into the console (Firestore > Rules) and publish, then create the indexes by hand: the exact list, in order, is `docs/RULES_TO_PASTE.md`. Paste again whenever either file changes.
5. For backups: turn on the Google Drive API and add the `drive.file` scope to the OAuth consent screen (`docs/PROGRESS.md` section 5).

## Run
| Command | What it does |
|---|---|
| `npm run dev` | app on http://localhost:5173 against your Firebase project (no emulators needed) |
| `npm run build` | production build |
| `npm run lint` / `npm run typecheck` / `npm test` | checks and shared unit tests |
| `npm run test:rules` | rules tests; needs Java, so run in CI (`.github/workflows/rules-tests.yml`) |
| `npm run icons -w app` | regenerate PWA icons from `app/src/assets/brand` |
| `/design-system` route | the design system board, for checking light and dark |

The app name, tagline and logo live in `app/src/config/brand.ts` and `app/src/assets/brand`.

## Try it
Sign in with Google, choose "I deliver", finish the wizard (or "Try with sample data"), open Today and tap rows. Join from a second account with the customer code to see the customer app.
Offline: turn the network off and mark deliveries; they sync when you are back (the Today header shows how many are waiting).
