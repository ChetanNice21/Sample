# DoorDelee: prompts to run in Claude Code

How to use: open Claude Code in this folder and type:

> Read PROMPTS.md and execute Prompt 1.

When Prompt 1 is done and you have approved the plan, type:

> Execute Prompt 2.

Then Prompt 3 and Prompt 4 in the same way. Run `/clear` between prompts (CLAUDE.md is re-read automatically).

## Which model to use (Claude Code)

Use the strongest model where mistakes are expensive (planning, data model, security rules, money logic, offline sync) and a faster model where the work is following a clear design (screens, forms, lists).

| Stage | Model | How to set it |
|---|---|---|
| Prompt 1 (study design, plan, data model, rules) | **Opus** | Start Claude Code, type `/model opus`, then press Shift+Tab to enter Plan mode |
| Prompt 2 Steps 1, 2 (foundation, auth, security rules) | **Opus** | `/model opus` |
| Prompt 2 Steps 3 to 8 (wizard, customers, Today, customer app, dashboard) | **Sonnet** | `/model sonnet` |
| Prompt 3 Steps 1, 2, 5 (ledger billing, UPI flow, backup and restore) | **Opus** | `/model opus` |
| Prompt 3 Steps 3, 4, 6, 7 (bills UI, pause, offers, notifications) | **Sonnet** | `/model sonnet` |
| Prompt 4 | **Sonnet** (Opus for the performance and accessibility pass) | `/model sonnet` |
| Hard bug that Sonnet cannot fix in two tries | **Opus** | `/model opus` |

Shortcut: `/model opusplan` uses Opus while in Plan mode and switches to Sonnet when it starts executing. It is a good default for Prompts 2 to 4. If a model name is not accepted, run `/model` and pick from the list.

Rules for any model: keep each session focused on one step, run `/clear` between prompts, and let subagents do bulk reading (see Prompt 1) so the main session stays small.

## Token efficiency (the rules behind every prompt below)

- **Study the design once, then work from notes.** Prompt 1 writes `docs/DESIGN_INDEX.md` (one short line per screen: file name, what it shows, states, which build step uses it) and `docs/TOKENS.md` (colours, type, spacing, radius). Every later session reads those two small files, not the 70 PNGs again.
- **Images are expensive; HTML is worse.** Never read `design/html` whole. Look at a PNG only for the screen you are building right now. Use grep on `design/html/DS.html` if an exact value is needed.
- **Export design PNGs at 1x** (390 px wide for mobile, 1440 px for desktop), not 2x. Smaller images cost fewer tokens and are enough to match the layout.
- **One step per session.** Finish a step, commit, run `/clear`, then start the next. Git history and `docs/` carry the memory, not the chat.
- **Check screenshots sparingly.** After a step, screenshot only the screens you touched, mobile first, desktop once at the end. Fix at most two rounds, then list what is still off instead of looping.
- **Keep outputs short.** Run lint, type checks and tests quietly (show only failures or the last 20 lines). Do not re-read files you just wrote. Read files with search or line ranges, not whole.
- **Short reports.** After each step, reply in five lines or less: what was done, what was checked, what is next.
- **Subagents for bulk reading and searching** (Sonnet or Haiku), returning summaries. The main session keeps decisions and code only.
- **Keep `CLAUDE.md` short**; it is loaded in every session. Put long details in `docs/` and read them only when needed.
- **Check usage** with `/cost` (and `/context` if available) between steps. If a session grows large, run `/compact` with a focus such as "keep the current step, decisions and file list".

Before you start:
- Put the exported design in `design/png` (one PNG per artboard, same names as in the canvas) and `design/html` (reference only).
- Create a Firebase project and put its config in `.env` (never commit it). If you have not done this yet, Claude Code should use the Firebase emulators first.

---

## Prompt 1: Study the design and make a plan (no code yet)

Run this with Opus in Plan mode (`/model opus`, then Shift+Tab).

```
Build DoorDelee from the design in design/ and the spec in docs/PRODUCT_BRIEF.md.
Follow CLAUDE.md.

Do NOT write app code yet. First study everything and give me a plan.

How to work (model use):
- You are the planner. Make all architecture, data model, security rule, offline sync and billing
  decisions yourself in this main session.
- For bulk reading, use subagents on the Sonnet model: for example, one subagent per flow group
  (setup wizard, Today and staff, customers, billing and payments, backup and offers, customer app)
  to go through the PNGs and HTML in design/ and return a compact summary of screens, states,
  fields, actions and components. Do not paste whole HTML files into the main session.
- Use a subagent to research current setup details where you are unsure (for example the current
  shadcn/ui Base UI init command, the Firestore persistent cache setup for web, vite-plugin-pwa and
  FCM web push on iOS) and report back what is current. Do not rely on memory for these.
- Review your own plan once at the end as a critic: look for gaps, risky assumptions, security
  holes and anything the design needs that the brief does not say.

The plan must contain:

1. Design inventory: list every artboard in design/png (about 70) and group them into flows
   (setup wizard, Today, customers, billing and payments, backup and restore, offers, staff,
   customer app, logo, states like offline). Note which have both mobile and desktop versions.
2. Design tokens: from the DS board extract colours (light and dark), typography, spacing, radius,
   shadows, status colours and component styles. Show them as a proposed theme file.
   Only the Today screens (TD_m, TD_m_dk, TD_d, TD_d_dk) are restyled with the new design system;
   the others are older, so plan to apply the design system to them.
3. Component plan: the shadcn components and app wrappers needed (components/ui and components/app).
4. Data model and Firestore structure (ledger-based money, vendor isolation) plus draft security rules.
5. Folder structure, routing for the owner, staff and customer roles, and the offline and sync approach.
6. Phased build order matching the phases in docs/PRODUCT_BRIEF.md.
7. Conflicts and gaps between the design and the brief, and any questions for me.
8. For each build step in Prompts 2 to 4, say whether it is better done with Opus or Sonnet
   and why, so I can switch with /model.

Token rules for this prompt: do not paste design HTML or long file contents into the main session;
keep every document short and in tables or one-line entries.

Save these three files, then stop and wait for my approval before building:
- docs/DESIGN_INDEX.md: one line per artboard (file name, what it shows, key states, which build step
  uses it, mobile or desktop). Later steps will read only the rows they need.
- docs/TOKENS.md: the extracted design tokens (colours light and dark, type scale, spacing, radius,
  shadows, status colours).
- docs/PLAN.md: the plan above, as short as possible (target under 400 lines).
```

---

## Prompt 2: Build Phase 1 (MVP)

Model: Opus for Steps 1 and 2, then `/model sonnet` for Steps 3 to 8 (or use `/model opusplan`).
Tell Claude Code which steps to run, for example "Execute Prompt 2, Steps 1 and 2 only".

```
Build DoorDelee Phase 1 (MVP) from the design in design/ and the spec in docs/PRODUCT_BRIEF.md,
following docs/PLAN.md and CLAUDE.md.

Work through the steps below in order, one step at a time, and keep token use low:
- At the start, read only docs/PLAN.md, docs/TOKENS.md, and the rows of docs/DESIGN_INDEX.md for the
  current step. Open a PNG from design/png only for the screen you are building now. Never read
  design/html whole.
- After each step: run the app, screenshot only the screens you touched (mobile first, desktop once at
  the end), compare with the matching PNGs, and fix differences in at most two rounds. List anything
  still off instead of looping. Run lint and type checks quietly (show only failures), then make a git
  commit.
- Report in five lines or less after each step, then stop so I can run /clear and start the next step,
  unless I said to continue. If something is unclear, or the design and brief disagree, stop and ask.

STEP 1 Foundation
- Scaffold Vite + React + TypeScript + Tailwind + shadcn/ui (Base UI option) + vite-plugin-pwa.
- Set up Firebase (Auth, Firestore with persistent offline cache, Functions, FCM) using the Emulator
  Suite for local development. Read config from .env (never commit keys; add .env to .gitignore).
- Extract the design tokens from the DS board (light and dark) into one theme file.
- Build the wrapper components in components/app (DeliveryCard, StatusChip, QuantityStepper,
  AmountText, SocietySection, EmptyState, BottomSheet, ConfirmDialog, StatCard) and a /design-system
  route that shows them.
- Put the logo, app name and tagline in one swappable place (placeholder wordmark for now).
- Make the PWA installable with offline caching of the app shell.

STEP 2 Login and roles
- Google sign-in (phone OTP as a fallback), the Welcome screen, and the "I deliver / I receive" choice.
- Join a vendor through an invite link or 6-digit code.
- Firestore security rules: every record carries businessId; an owner sees only their own business,
  staff only their assigned route, a customer only their own records with each vendor.
  Write emulator tests for these rules.

STEP 3 Owner setup wizard (W1 to W7, plus the desktop versions)
- Business profile (with UPI ID), items with units (including custom units), pack sizes and rates,
  areas with wings/buildings ("+ Add wing" only, no defaults, no flat ranges), houses and plots,
  delivery settings and cutoff time, delivery staff, and the review screen.
- Rates have an effective-from date (rate history). Steps can be skipped and edited later.

STEP 4 Customers
- Customers list, Add customer (flat version with society, wing dropdown and flat number textbox;
  house or plot version), customer detail, schedule and default order, and opening dues.

STEP 5 Today's deliveries (owner and staff)
- Build exactly like TD_m, TD_m_dk, TD_d, TD_d_dk, with the loading summary, collapsible societies
  in route order, tap to mark delivered with undo, Not delivered with reason, partial quantity,
  extra item, and "mark all delivered".
- Staff limited view (D6, ST_d): assigned route only, Delivered and Not delivered only.
- Works fully offline with a visible sync indicator. Store who marked each delivery and when.

STEP 6 Customer app
- Customer home, tomorrow's change and skip (until the cutoff, enforced on the server), pause range,
  calendar, and a vendor switcher. Each vendor stays separate.

STEP 7 Dashboard and billing basics
- Owner dashboard (quantities per item, earnings, society breakdown).
- Customers menu with the per-vendor monthly bill and the WhatsApp message via a wa.me link.

STEP 8 Wrap-up
- Empty, loading, error and offline states on every screen, light and dark mode, and a Lighthouse
  PWA check. Write a README with setup and run instructions and a list of anything from the brief or
  design that Phase 1 does not yet cover.

Rules throughout: use sample data seeded through the emulator for testing, keep components small and
typed, add no extra UI libraries, and if the design shows something the brief does not cover (or the
reverse), list it for me instead of guessing.
```

---

## Prompt 3: Build Phase 2

Model: Opus for Steps 1, 2 and 5 (ledger, UPI flow, backup and restore); Sonnet for Steps 3, 4, 6 and 7.
Run it in two or three sittings, for example "Execute Prompt 3, Steps 1 and 2 only".

```
Build DoorDelee Phase 2 as described in docs/PRODUCT_BRIEF.md (section 16) and docs/PLAN.md.
Same token-efficient method as Prompt 2: read only docs/PLAN.md, docs/TOKENS.md and the needed rows of
docs/DESIGN_INDEX.md; open only the PNGs for the screens in the current step; screenshot only touched
screens; at most two fix rounds; quiet lint and type checks; commit; report in five lines or less.

STEP 1 Ledger billing and dues
- Ledger entries for bills, payments, previous dues and adjustments. Manual previous dues.
- Cumulative bill (previous unpaid dues listed month by month + current month), oldest-first allocation,
  partial payments, "Due for 2+ months" filter.
- Rate history and day-specific rates applied correctly in bills.

STEP 2 UPI payments (no payment gateway)
- Android: upi:// deep link. iPhone and desktop: QR with Copy UPI ID.
- "I have paid" form (optional UTR), owner confirmation screen, owner can also record cash or UPI payments.

STEP 3 Bills and sending
- PDF bill with UPI QR, the WhatsApp message with cumulative dues, bulk send one by one with "Bill sent" status.

STEP 4 Pause, schedules, holidays, complaints
- Pause ranges, alternate-day and weekday schedules, holidays and out of stock,
  the "Not received" flow, and customer plan changes.

STEP 5 Backup and restore
- Nightly backup per vendor (Cloud Function), keep 30 daily plus 12 monthly, "Backup now", list with
  preview, restore with typed confirmation and an automatic safety backup first, download and upload
  backup files, and the "Last backup" status.

STEP 6 Offers and notifications
- Offers: create, schedule, audience selection, banner carousel, offer detail with Order button,
  results for the owner, mute option.
- Web push (FCM): delivery done, cutoff reminder, bill ready, payment confirmed, offers.
  Tapping a notification opens the right screen. Include the Add to Home Screen prompt for iPhone.

STEP 7 Wrap-up
- Update the README and list anything still missing.
```

---

## Prompt 4: Build Phase 3

Model: Sonnet for the features; switch to Opus for the final accessibility and performance pass.

```
Build DoorDelee Phase 3 as described in docs/PRODUCT_BRIEF.md (section 16).
Same token-efficient method as before: read only the docs and design rows you need, screenshot only
touched screens, at most two fix rounds, quiet lint and type checks, commit, report briefly.

- Delivery staff and routes polish: assign routes, takeover by the owner, change history.
- Multiple vendors per customer with the "All vendors" summary (today's status only, never a combined bill).
- One-time orders for on-demand items.
- Optional purchase cost per item and estimated profit.
- CSV/Excel import and export, with a column-mapping preview for customer import.
- Regional languages (Hindi and Marathi), using a translation structure that makes adding more easy.
- Final pass: accessibility (contrast, keyboard, focus), performance on a mid-range Android over 4G,
  and a deployment guide for Firebase Hosting.
```

---

## Handy follow-ups

- "Continue from Step N of Prompt 2." (use this if Claude Code stops partway)
- "Compare the Customers screen with design/png/Customers.png and fix every difference."
- "Replace the placeholder logo with the files in design/png/logo-final and update the PWA icons."
- "List everything in docs/PRODUCT_BRIEF.md that is not implemented yet."
