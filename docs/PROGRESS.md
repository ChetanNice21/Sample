# DoorDelee progress

Read this first in every new session, along with CLAUDE.md and docs/PLAN.md. Last updated 2026-12-21.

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

## 2. Done
| Step | Commit |
|---|---|
| Prompt 1: design study, DESIGN_INDEX, TOKENS, PLAN, PNG re-renders, git init | 04aaa97 |
| Prompt 1 follow-up: decisions on custom fields and phone auto-link in PLAN.md | 4919546 |
| This progress file | see `git log -1 -- docs/PROGRESS.md` |

No app code exists yet.

## 3. Next
1. Run `/clear`.
2. Run `/model opus`.
3. Type: **Execute Prompt 2, Steps 1 and 2 only.**
4. Then `/clear` and `/model sonnet`, and type: **Execute Prompt 2, Step 3.** Continue one step per session, using the model table in PLAN.md §8.

## 4. Unfinished, known issues, check later
- **Versions:** TypeScript 7 and @tanstack/react-table 9 are new majors. At Step 1, check typescript-eslint and shadcn support before pinning (PLAN header).
- **shadcn:** confirm the Base UI init flag (`npx shadcn@latest init -t vite`, then check `--help` for `-b base`) and the generated style name in components.json.
- **Firebase Messaging:** `getToken` is deprecated in favour of `register()`/`onRegistered`. Check the current API at Phase 2 Step 6.
- **iOS:** test sign-in (popup or redirect), Firestore persistence and web push on a real iPhone, as an installed PWA on iOS 16.4 or later.
- **Bad mock data:** the design has inconsistent numbers (C2 vs BC_m, 29 billed days on 21 Dec). Use the layout only, never as logic.
- **Missing design:** wing dropdown on X1. No board exists for desktop staff reason, dashboard desktop or wizard desktop steps other than IT_d, AR_d and AC_d; use the desktop shell.
- **Git:** this is a new local repo with no remote yet, and commits so far are on the default branch.
- **Later hardening:** add App Check and rate limits on join codes (Phase 3).

## 5. Setup outside the code
- **Firebase:** no project created yet. Phase 1 uses emulators only.
- **.env:** not created yet. When a real project exists, add these names (values stay out of git): VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_VAPID_KEY, VITE_USE_EMULATORS.
- **Tools on this machine:** Node 26.11.1 via nvm. Google Chrome is used for headless renders and screenshots. Playwright browsers are cached.
