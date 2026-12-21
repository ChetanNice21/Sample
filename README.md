# DoorDelee

Recurring-delivery tracker (milk, newspaper, ghee and more) for small vendors, their helpers and their customers.
Installable PWA and responsive web app (390 px phone, 1440 px desktop, light and dark).
Product spec: `docs/PRODUCT_BRIEF.md`. Plan: `docs/PLAN.md`. Progress and known issues: `docs/PROGRESS.md`. Skipped items: `docs/LATER.md`.

## Stack
Vite, React, TypeScript, Tailwind, shadcn/ui (Base UI), Motion, Lucide, TanStack Table, Sonner, Vaul, react-hook-form + zod, date-fns, vite-plugin-pwa.
Backend: Firebase (Google sign-in, Firestore with persistent offline cache). Cloud Functions exist in `functions/` but are switched off in Phase 1.

## Layout
- `app/` the web app. `shared/` pure domain code (money, rates, schedules, bills) used by the app and tested with Vitest.
- `functions/` Cloud Functions (off). `tests/rules/` security rules tests (CI only). `design/` boards (PNG = source of truth).

## Setup
1. Node 26 (nvm) and `npm install` at the repo root.
2. Create a Firebase project (Firestore in `asia-south1`, production mode; Authentication with **Google** only). Steps: `docs/PROGRESS.md` section 5.
3. Copy `.env.example` to `.env` and fill the web app config. Keep `VITE_ENABLE_FUNCTIONS=false` and `VITE_ENABLE_PHONE_AUTH=false`. Never commit `.env`.
4. Paste `firestore.rules` into the console (Firestore > Rules) and publish. Create the indexes in `firestore.indexes.json` by hand (Firestore > Indexes), including the `members.uid` and `customers.phone` collection-group exemptions. Paste again whenever either file changes.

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
