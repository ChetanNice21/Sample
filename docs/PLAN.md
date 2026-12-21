# DoorDelee build plan

- Inputs: docs/PRODUCT_BRIEF.md (behaviour), design/png (looks), docs/TOKENS.md, docs/DESIGN_INDEX.md.
- Decisions made with the user (2026-12-21):
  - Owner nav uses the design's 5 tabs.
  - Extra non-UI deps allowed: react-router, qrcode, SheetJS xlsx, i18next.
  - Bill PDFs are print CSS only, with no PDF library.
  - Phase 1 runs on the Firebase emulators only.
- §7 items 9 and 11 were decided 2026-12-21: "Add custom field" is hidden until Phase 3, and phone auto-link happens only for OTP-verified phones.

Current versions (npm, 2026-12-21; re-check with `npm view` at Step 1 and pin exactly):
- react 19.3.1, vite 8.4.5, tailwindcss and @tailwindcss/vite 4.3.5, shadcn CLI 4.24.1
- motion 15.0.3, lucide-react 1.94.0, recharts 3.11.3, @tanstack/react-table 9.3.3, sonner 2.0.8, vaul 1.1.2
- react-hook-form 7.94.0, zod 4.6.7, @hookform/resolvers 7.0.24, date-fns 4.4.0 + @date-fns/tz 1.5.0
- vite-plugin-pwa 2.0.0
- firebase 13.5.1, firebase-tools 16.0.1, firebase-functions 7.4.1, firebase-admin 14.7.0, @firebase/rules-unit-testing 6.0.0
- shadcn init: `npx shadcn@latest init -t vite` (Base UI is the default; check `--help` for `-b base`).
- TypeScript 7.x is new: use it only if typescript-eslint supports it, else the latest 5.x/6.x.

## 1. Design inventory (76 boards; m = 390 px, d = 1440 px)
| Flow | Mobile | Desktop |
|---|---|---|
| Design system and logo | — | DS (light and dark), LogoD; LogoM (m) |
| Auth and join | Welcome, X1 | — |
| Setup wizard | W1, Setup (items, step 2), CU_m, W3, W4, W5, AC_h_m, W6, W7 | IT_d, CU_d, AR_d, AC_d |
| Today (owner) | **TD_m, TD_m_dk** (new DS), Today (old), D1 (exceptions), X4 (offline) | **TD_d, TD_d_dk** |
| Staff | D6, SR_m | ST_d, SR_d |
| Customers (owner) | Customers, D2 (detail), D3 (record payment) | AC_d |
| Dashboard and alerts | Dashboard, D5 (attention inbox) | — |
| Billing and payments (owner) | Bill (WhatsApp), D4 (bulk send), OC_m, PDF (A4) | BW_d, OC_d |
| Customer app | CustomerHome, CHO_m, C1 to C6, BC_m | CHO_d, BC_d |
| Customer pay | C7, PA_m, PP_m | PQ_d, PP_d |
| Offers and notifications | OFC_m, OFL_m, OFD_m, NTF_m, X2, X3 | OFC_d, OFL_d, OFD_d, NTF_d |
| Settings | S1, S2 (rates), S3 (holidays), S4 (profit), S5 (backup), S6 (language) | BK_d |
| Backup and restore | BP_m, RS_m | RS_d |

There is no W2 board: wizard step 2 is "Setup" / IT_d. Boards without their own desktop version take the desktop shell (sidebar plus content plus side panel) with the same content. Only TD_* use the new DS styling. The older boards share its palette and fonts but use carded rows, so restyle them to TD_* patterns: flat grouped rows, the hero, pill chips and token colours.

## 2. Design tokens (summary; full tables go in TOKENS.md)
- Colours (light / dark):
  - bg #F6F1E7/#0C1812, surface #FFF/#13241B, surface2 #EEE7D8/#1A3025
  - text #17251D/#EAF1EA, muted #546055/#A5B8AA, border #E0D7C4/#27402F
  - primary #0F5E3E/#4FCB8E, on-primary #FFF/#05241A
  - accent #E39A1E/#F2B84B, on-accent #2B1B00
  - hero #0F4A33/#16402F, on-hero, hero-muted, ring = primary
  - Status pairs (fg/bg): success #0B6B3A/#DDF1E4 (dark #74E0A6/#12392A); warn #7A4600/#FBE8BD; danger #A3261B/#FBE1DC; pending #4F5A52/#E9E4D8. The dark set is in TOKENS.md.
- Fonts: Baloo 2 700 (display and headings, -0.005em), Noto Sans 400 to 700 (body 16/1.45), Noto Sans Devanagari fallback. Self-host with @fontsource so they work offline.
- Type scale: display 36/1.1, heading 26/1.2, h2 22, section 20, card header 19, row name 17/600, body 16, label 15/600, caption 14 muted, chip and meta 13. Amounts: hero 32, amount 30, delta 24, quantity 22, stepper 24. All numerals use tabular-nums.
- Spacing: 4/8/12/16/24. Page padding 16; rows 10×16.
- Radius: field 10, button and stepper 12, card and toast 14, empty state 16, hero 20 (mobile bottom 28), sheet top 24, chip pill.
- Borders: 1 for dividers and cards; 1.5 for inputs and outline buttons; 2 for focus and error. Focus ring: 3px outline in success-bg.
- Elevation is flat. The only shadow is the toast: `0 6px 18px rgba(8,20,14,.18)` (.22 in dark).
- Sizes: buttons and inputs 48, stepper 48×48, list row 64, card header 56, filter pill 44, sheet radio row 52.
- Icons: Lucide, stroke 2 (2.5 for chips and status circles, 3 for the toast and sync check); sizes 14/16/20/22.

## 3. Component plan
- components/ui (shadcn, Base UI): button, input, label, select, checkbox, radio-group, switch, tabs, dialog, alert-dialog, popover, dropdown-menu, command (Ctrl+K), calendar, progress, badge, separator, skeleton, table, tooltip, sonner, drawer (Vaul), form.
- components/app (screens use only these):
  - Shell: AppShell, BottomNav, Sidebar, PageHeader, BrandLockup (reads config/brand), SyncIndicator, OfflineBanner, RoleBanner, CommandBar.
  - Today: LoadSummaryHero, FilterPills, SocietySection (collapsible, progress, mark-all), DeliveryRow (tap, swipe, long-press; 5 status variants), DeliveryDetailPanel (desktop), SelectionBar, ReasonSheet, ExceptionSheet (partial, not delivered, extra item).
  - Shared: StatusChip, QuantityStepper, AmountText (₹ with Indian grouping, paise to rupees), StatCard, EmptyState, BottomSheet (Vaul on mobile, Dialog on desktop), ConfirmDialog (optional typed confirmation), UndoToast, ChipGroup, SegmentedControl, FormField, WarningBanner, ProgressBar.
  - Domain: CustomerCard, CalendarMonth (colour-coded), BillBreakdown (dues by month), WhatsAppPreview, VendorSwitcher, TomorrowCard, OfferCard, QRPayCard, AllocationList, BackupRow, WizardProgress.
- A /design-system route renders every wrapper in light and dark.

## 4. Data model (Firestore; money in integer paise; dates are `YYYY-MM-DD` strings in the business timezone)
Top level:
- `users/{uid}`: profile, phone, phoneVerified, lastRole. This is the only record without businessId.
- `joinCodes/{code}`: {businessId, kind: customer|staff, expiresAt}. Read and redeemed only through a callable function.

Under `businesses/{bid}`. Every doc also stores `businessId` (for collection-group queries and checks):
| Collection | Key fields | Writers |
|---|---|---|
| (doc) | name, ownerUid, tz, cutoffMin, days, shifts, currency, lang | owner |
| public/profile | name, upiId, phone, whatsapp, logo | owner; read by members |
| members/{uid} | role owner\|staff, areaIds[], status | owner, plus the join function |
| items/{id} | name, unit, kind recurring\|onDemand, packSizes[{id,label,qty}] | owner |
| rates/{id} | itemId, packSizeId, effectiveFrom, amount, byWeekday? | owner (create only, so history is kept) |
| itemCosts/{itemId} | purchase cost (owner only, never readable by customers) | owner |
| areas/{id} | kind society\|houses, name, routeOrder, wings[{id,name}] | owner |
| customers/{id} | name, phone, linkedUid?, areaId, wingId?, flat?, houseNo?, address?, status | owner |
| plans/{id} | customerId, customerUid?, effectiveFrom, schedule, items[{itemId,packSizeId,qty}] | owner; customer via function |
| orderChanges/{date_cid} | qty overrides or skip, customerUid | owner; customer via function (cutoff check) |
| pauses/{id} | customerId, from, to, by | owner; customer via function |
| holidays/{id} | date, itemId? ; also outOfStock flags | owner |
| deliveries/{date_cid} | date, customerId, customerUid?, areaId, routeOrder, label (name, flat), lines[{itemId,packSizeId,planned,delivered}], extras[], status pending\|delivered\|notDelivered\|skipped, reason, note, markedBy, markedAt | owner; staff (status fields only, own area) |
| changeLog/{id} | entity, entityId, before, after, by, at | function trigger, append-only |
| ledger/{id} | customerId, customerUid?, type bill\|payment\|openingDue\|adjustment\|reversal, amountPaise (+ for debit, − for credit), period YYYY-MM or "before", method?, refId, createdBy, createdAt | owner/function; **create only, no update or delete** |
| bills/{cid_YYYY-MM} | snapshot of lines, dues by month, total, ledgerEntryId, sentAt | function (sentAt by owner) |
| paymentClaims/{id} | customerId, customerUid, amountPaise, utr?, paidOn, status claimed\|confirmed\|rejected | customer creates; owner confirms |
| offers/{id}, offers/{id}/stats | title, msg, image, itemId, validTill, audience, sendAt; seen and ordered counts | owner |
| notifications/{id} | toUid, kind, payload, read | function; recipient marks read |
| backups/{id} | at, kind daily\|monthly\|manual\|safety, counts, storagePath | function |

Rules for money and records:
- **Outstanding balance** = sum of ledger amounts for the customer. It is never stored as the truth. (Phase 2 Step 2: a derived cache `dues`/`duePaise`/`dueSince` on the customer doc is updated with increments in the same batch as each ledger entry, for lists and the dashboard; the ledger stays the truth and the customer screen repairs a drifted cache.)
- **Oldest-first allocation** is derived by matching debits (bills and opening dues, oldest period first) against credits. Corrections are reversal or adjustment entries.
- **Ledger IDs are deterministic** (`bill_{cid}_{YYYY-MM}`, `pay_{claimId}`, `open_{cid}_{n}`), so retries and offline replays are idempotent.
- **Bill** = Σ delivered qty × the rate in force on that date (weekday override first, then latest effectiveFrom ≤ date), + extras and one-time orders. Only the total is rounded, to the nearest rupee. Skipped and not-delivered days cost nothing.
- **Month close**: a scheduled function writes the bill ledger entry on the 1st (business timezone). (Free plan, Phase 2 Step 2: the owner closes each month from the Billing tab; same deterministic ids, plus a stored `bills/{cid_month}` doc.)
- **Past-month edits**: editing a delivery in an already-billed month triggers an adjustment entry plus a changeLog row.

### Security rules (draft, tested in the emulator in Step 2)
- `isOwner(bid)`: `get(businesses/bid).ownerUid == uid`. `isStaff(bid)`: the member doc has role staff and status active. `areaOk`: `resource.data.areaId in member.areaIds`.
- The owner gets full read and write on their own business, except ledger (create only) and changeLog (read only).
- Staff:
  - **Read**: `deliveries` where areaOk, items (names only), areas, public/profile.
  - **Update** `deliveries`: only when `diff().affectedKeys().hasOnly([status, reason, note, markedBy, markedAt])`, status ∈ {delivered, notDelivered, pending}, and markedBy == uid. Undo is allowed only if the previous markedBy == uid.
  - No access to customers, rates, ledger, bills or itemCosts.
- Customers:
  - Read only docs where `customerUid == uid` (deliveries, plans, ledger, bills, claims, pauses), plus public/profile, items and current rates of linked businesses.
  - Create paymentClaims with status claimed and their own uid.
  - Every other customer write goes through callable functions, which enforce the cutoff using server time in the business timezone.
- Every create checks `request.resource.data.businessId == bid`. A collection-group query must filter by customerUid and match the rules.
- Joining: the redeemJoinCode callable function rate-limits attempts per uid. Auto-linking by phone happens only when `phoneVerified` is true (signed in with phone OTP). Otherwise (for example Google sign-in) it creates a join request (D5) for the owner to approve, or the customer joins with the invite link or 6-digit code. Never link by an unverified phone number.
- Storage: `backups/{bid}/**` for the owner only; offer images are owner-write and member-read.

## 5. Structure, routing, offline
- Repo (npm workspaces):
  - `app/` (Vite)
  - `functions/` (Cloud Functions v2, Node 22)
  - `shared/` (pure TS domain: rates, schedule expansion, bill calc, allocation, dates in the business timezone), tested with Vitest and imported by both the app and functions
  - `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`
- app/src:
  - `config/brand.ts` and `assets/brand/` (logo, name, tagline)
  - `styles/theme.css`, `components/ui`, `components/app`
  - `features/<flow>/` (screens, hooks)
  - `lib/firebase.ts` (persistentLocalCache with multi-tab, emulators when `VITE_USE_EMULATORS`)
  - `lib/sync.ts`, `i18n/`, `routes.tsx`, `sw.ts`
- Routes (react-router):
  - Public: `/welcome`, `/join/:code`, `/role`.
  - Owner `/o/:bid/`: `today`, `customers[/:id]`, `billing`, `offers`, `dashboard`, `settings/*`, `setup/:step`.
  - Staff: `/s/:bid/today`.
  - Customer `/c/`: `home`, `calendar`, `bills`, `profile`, `offers/:id`, `pay/:bid`; the vendor comes from VendorSwitcher (`?v=bid`).
  - `/design-system`.
  - A role guard picks the shell. "Switch role / business" sits in Settings and Profile.
- Navigation:
  - Owner mobile: Today · Customers · Billing · Offers · Settings, with Dashboard behind a header icon on Today and Billing. Offers stays hidden until Phase 2.
  - Owner desktop sidebar: Today, Customers, Billing, Offers, Dashboard, Settings, plus the Ctrl/Cmd+K bar.
  - Customer mobile: Home · Calendar · Bills · Profile. Customer desktop top nav adds Offers.
- Offline:
  - Firestore persistent cache. The day sheet (`deliveries` for tomorrow) is generated by a scheduled function at cutoff, so devices have it cached overnight.
  - If tomorrow's sheet is missing, the owner client builds it locally from cached plans, using deterministic IDs.
  - Marks are plain `setDoc(merge)` writes that queue offline.
  - SyncIndicator: snapshot listeners with `includeMetadataChanges` count docs with `hasPendingWrites` ("3 changes waiting to sync"), together with `navigator.onLine`. Not `onSnapshotsInSync`.
  - Money writes are always new docs. The PWA shell and fonts are precached by vite-plugin-pwa injectManifest.
- Service worker: a single `sw.ts`, running Workbox precache plus `firebase/messaging/sw`. FCM uses `register()`/`onRegistered`, falling back to `getToken`.
- Auth: Google uses popup in dev. In production use Firebase Hosting with authDomain set to the app domain, so redirect works. The phone OTP fallback uses an invisible reCAPTCHA; the emulator prints the SMS codes.

## 6. Build order (phases from the brief)
- **Phase 1 (Prompt 2):**
  1. Foundation, tokens, wrappers, PWA.
  2. Auth, roles, join, rules with tests.
  3. Wizard W1 to W7 plus desktop.
  4. Customers, add customer, detail, opening dues (ledger openingDue entries), and a small pending join requests list (approve or decline) until D5 arrives in Step 7.
  5. Today for owner and staff, offline.
  6. Customer app: home, tomorrow change and skip through a callable function, calendar, vendor switcher.
  7. Dashboard plus the Billing tab with the computed monthly bill and the wa.me message.
  8. States, dark mode, Lighthouse, README.
- **Phase 2 (Prompt 3):**
  1. Full ledger, month close, allocation, rate history and day rates.
  2. UPI deep link, QR, claim, confirm.
  3. Print-CSS PDF, bulk send.
  4. Pause, schedules, holidays, not received.
  5. Backup and restore functions to Storage (JSON plus xlsx).
  6. Offers plus FCM plus the Add to Home Screen prompt.
  7. Wrap-up.
- **Phase 3 (Prompt 4):** staff routes and takeover, All vendors summary, one-time orders, profit, CSV import and export with mapping, Hindi and Marathi (i18next), optional extra fields per item (for example brand or fat %), final accessibility and performance pass, deploy guide.

## 7. Conflicts and gaps (design wins for looks, the brief wins for behaviour)
1. Nav: the design's 5 tabs, as decided. The brief's 4 tabs are dropped.
2. Tap to deliver:
   - TD_m shows a swipe-left "Not delivered" action and no tap affordance. Plan: tap = delivered (brief), swipe-left = Not delivered (design), long-press or ⋯ = D1 exception sheet (brief).
   - Delivered rows sort below pending ones.
3. Society controls:
   - "Mark all in society" (brief) has no place on TD_m. Add it to the expanded society header's ⋯ menu, with a ConfirmDialog.
   - Desktop uses the TD_d multi-select bar.
4. Skipped and filters:
   - "Skipped today" and the item filter (brief) are missing on TD_m. Restyle the old Today's collapsed "Skipped today" section under the societies.
   - The item filter goes inside the "Filters" pill.
5. Sync text: X4 says "6 waiting to sync" and the brief says "3 changes". Use the live count.
6. The "Other" not-delivered reason requires a note (SR_m). This is a small behaviour addition. Proposed: accept it.
7. C2 (bills) shows no previous dues, while BC_m does. Use BC_m for the Bills tab; the board's mock numbers are inconsistent and not logic.
8. X1 has no wing field, but societies can have wings. Add the wing dropdown (brief behaviour).
9. Additions with no conflict: "WhatsApp same as phone", "Applies to: the night before" (cutoff), Skip for now on every wizard step, Import and Invite tabs in W5, "Add custom field" in items (**decided**: not in the brief; hide the button in Phases 1 and 2; Phase 3 adds optional extra fields per item, for example brand or fat %), the custom-unit bill label, and "Switch to my business" in C6.
10. Desktop OFC_d text "own customers only" next to the "All" audience: All means all of the owner's own customers.
11. Auto-linking by phone is a security risk with Google sign-in. **Decided**: auto-link only when the phone is verified by OTP. Otherwise the owner approves a join request (D5), or the customer uses the invite link or 6-digit code. Never link by an unverified phone number.
12. The brief's Phase 1 has no ledger, but add-customer takes opening dues. Create openingDue ledger entries in Phase 1 and build the full ledger UI in Phase 2.
13. Stack versions to confirm at Step 1: TypeScript 7 and @tanstack/react-table 9 are new majors. Prefer the newest versions that typescript-eslint and shadcn support. @fontsource fonts, Vitest and the Firebase packages are dev or infra additions.
14. Brand: the LogoD sheet gives the mark and the tagline "Daily delivery, at your door". The placeholder lockup in config/brand plus generated PWA icons stay replaceable.

Self-review (critic) additions:
- Staff never read `customers`: names and flats are denormalised on delivery docs.
- Purchase cost lives in the owner-only `itemCosts`.
- Join codes are rate-limited.
- App Check comes in Phase 3.
- iOS: test persistence and push on a real device. iOS may evict the cache, so show the X3 prompt.

## 8. Model per step
| Step | Model | Why |
|---|---|---|
| P2 S1 foundation, S2 auth and rules | Opus | Architecture, security rules, offline setup |
| P2 S3 to S7 screens | Sonnet | Following design and plan |
| P2 S5 Today offline and sync | Sonnet; Opus if sync bugs | Mostly UI, but sync is subtle |
| P2 S8 wrap-up | Sonnet | Polish |
| P3 S1 ledger, S2 UPI, S5 backup and restore | Opus | Money correctness, data safety |
| P3 S3, S4, S6, S7 | Sonnet | UI and wiring |
| P4 features | Sonnet | Clear patterns |
| P4 accessibility, performance and deploy pass | Opus | Cross-cutting judgment |

