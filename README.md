# DoorDelee

Recurring-delivery tracker (milk, newspaper, ghee and more) for small vendors, their helpers and their customers.
Installable PWA and responsive web app (390 px phone, 1440 px desktop, light and dark).
Runs entirely on Firebase's free Spark plan (no Cloud Functions, Storage, SMS, push server or payment gateway).

## Docs index
| Doc | What |
|---|---|
| [PROGRESS](docs/PROGRESS.md) | what is built, decisions, known issues (read first) |
| [DEPLOY](docs/DEPLOY.md) | production project, Hosting deploy via GitHub Actions or Cloud Shell, rules paste, Drive/OAuth, release checklist, rollback |
| [RECOVERY](docs/RECOVERY.md) | what to keep and how to rebuild from scratch |
| [PAID_FEATURES](docs/PAID_FEATURES.md) | features that need a paid plan, the free alternative and what it gives up |
| [FREE_PLAN_BUDGET](docs/FREE_PLAN_BUDGET.md) | Firestore reads/writes per day per vendor, limits |
| [LATER](docs/LATER.md) | skipped items and what must be done before real users |
| [TRANSLATION_REVIEW](docs/TRANSLATION_REVIEW.md) | every Hindi and Marathi string (AI written) for a native review |
| [RULES_TO_PASTE](docs/RULES_TO_PASTE.md) | firestore rules and indexes to paste, in order |
| [PRODUCT_BRIEF](docs/PRODUCT_BRIEF.md), [PLAN](docs/PLAN.md), [PERFORMANCE](docs/PERFORMANCE.md), [TOKENS](docs/TOKENS.md) | spec, plan, Lighthouse results, design tokens |

## Status
- **Phase 1** (setup, Today, customers, customer app, dashboard): done.
- **Phase 2** (ledger billing and dues, month close, UPI "I have paid", bills and sending, schedules, holidays, plan changes, Not received, offers, in-app notifications, backup and restore to the owner's Google Drive): done.
- **Phase 3** (Steps 1 to 10: rules hardening, offline and IST fixes, Hindi and Marathi, design polish, performance, final review, launch documents): done. The Hindi and Marathi text is AI written and needs a native review.
- **Before real users** (see `docs/LATER.md` "Must do before real users" and `docs/DEPLOY.md` section E): rules tests green in CI (they have never run on a real runner), separate production Firebase project, Google OAuth consent screen published, a real-phone performance check.

## Free-plan limits (Firebase Spark)
50K Firestore reads and 20K writes a day and 1 GiB stored per project, 10 GB Hosting storage and 360 MB a day transfer, no Cloud Functions, Storage, SMS or push. The app keeps usage low (summary docs, pagination, listeners only on visible data); about 5 vendors fit in one project per day. Numbers: `docs/FREE_PLAN_BUDGET.md`; paid upgrades: `docs/PAID_FEATURES.md`.

## Stack
Vite, React, TypeScript, Tailwind, shadcn/ui (Base UI), Motion, Lucide, TanStack Table, Sonner, Vaul, react-hook-form + zod, date-fns, vite-plugin-pwa.
Backend: Firebase (Google sign-in, Firestore with persistent offline cache). Cloud Functions exist in `functions/` but are switched off (free plan); money, month close and backups run on the owner's device, guarded by the security rules.

## Layout
- `app/` the web app. `shared/` pure domain code (money, rates, schedules, bills) used by the app and tested with Vitest.
- `functions/` Cloud Functions (off). `tests/rules/` security rules tests (CI only). `design/` boards (PNG = source of truth).

## Setup
1. Node 26 (nvm) and `npm install` at the repo root.
2. Create a Firebase project (Firestore in `asia-south1`, production mode; Authentication with **Google** only). Steps: `docs/PROGRESS.md` section 5; for production see `docs/DEPLOY.md`.
3. Copy `.env.example` to `.env` and fill the web app config. Keep `VITE_ENABLE_FUNCTIONS=false` and `VITE_ENABLE_PHONE_AUTH=false`. Never commit `.env`.
4. Paste `firestore.rules` into the console (Firestore > Rules) and publish, then create the indexes by hand: the exact list, in order, is `docs/RULES_TO_PASTE.md`. Paste again whenever either file changes.
5. For backups: turn on the Google Drive API and add the `drive.file` scope to the OAuth consent screen (`docs/PROGRESS.md` section 5).

## Run
| Command | What it does |
|---|---|
| `npm run dev` | app on http://localhost:5173 against your Firebase project (no emulators needed) |
| `npm run build` | production build |
| `npm run lint` / `npm run typecheck` / `npm test` | checks, shared unit tests and translation tests |
| `npm run test:rules` | rules tests; needs Java, so run in CI (`.github/workflows/rules-tests.yml`) |
| `npm run icons -w app` | regenerate PWA icons from `app/src/assets/brand` |
| `/design-system` route | the design system board, for checking light and dark |

The app name, tagline and logo live in `app/src/config/brand.ts` and `app/src/assets/brand`.

## Try it
Sign in with Google, choose "I deliver", finish the wizard (or "Try with sample data"), open Today and tap rows. Join from a second account with the customer code to see the customer app.
Offline: turn the network off and mark deliveries; they sync when you are back (the Today header shows how many are waiting).
