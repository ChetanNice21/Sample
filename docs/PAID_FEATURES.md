# DoorDelee: features that need a paid plan or paid service

Decision: build everything on free resources for now. This file lists what the free version gives up and what a paid upgrade would add.
Check current prices and free limits before deciding. They change, and nothing here has been verified against today's pricing.

Marking:
- REQUIRED = the brief or launch really needs it, so a paid or alternative route must be chosen before that milestone.
- OPTIONAL = nice to have. The free alternative is good enough.

Status values: FREE-ALTERNATIVE BUILT / NOT BUILT / DEFERRED

## A. Needs the Firebase Blaze plan (pay as you go, card required, free allowance included)

| Feature | Why it needs paid | Free alternative used now | Marking | Do it when | Status |
|---|---|---|---|---|---|
| Push notifications (delivery done, cutoff reminder, bill ready, offers) | Sending push needs a server (Cloud Functions) | In-app notifications list and bell, plus "Share on WhatsApp" for offers | REQUIRED if customers must be alerted when the app is closed. Otherwise OPTIONAL | After Phase 2 test round, if customers miss updates | DEFERRED |
| Automatic nightly backup while the app is closed | Scheduled job needs Cloud Functions | "Back up now" and "Back up on open" (once a day) to the owner's Google Drive | OPTIONAL. REQUIRED once you have many vendors who forget to open the app | Before real customer data grows | DEFERRED |
| Offer images and logos upload | New Storage buckets need Blaze | Text, colour and icon banners | OPTIONAL | When owners ask for pictures | DEFERRED |
| Cutoff summary sent to owner ("tomorrow's changes") | Scheduled job | Shown as an alert list when the owner opens the app | OPTIONAL | With push notifications | DEFERRED |
| Scheduled monthly bill creation | Scheduled job | Bills are built on demand in the app | OPTIONAL | Only if owners want bills to appear without opening the app | DEFERRED |
| Limit on guessing 6-digit join codes | Needs server-side attempt counting | Owner must approve every join request, so a guessed code only sends a request | REQUIRED before wide launch (or use longer codes and expiry) | Before public launch | DEFERRED |
| Server-side payment confirmation checks, rate limits, abuse protection | Cloud Functions | Rules and owner confirmation | OPTIONAL | When abuse appears | DEFERRED |
| Tomorrow's day sheet and daily summaries built by a server | Scheduled job and triggers need Cloud Functions | The owner's device builds tomorrow's sheet once a day after the cutoff (remembered per device, redone after a customer or plan change) and rewrites `dailySummaries/{date}` 30 s after marks settle, only when it changed | OPTIONAL | With Functions, if owners often skip opening the app in the evening | FREE-ALTERNATIVE BUILT (Phase 2 Step 1). Gives up: no sheet until the owner opens Today after the cutoff; a day never opened on the owner's device has no summary; each build reads every customer and plan version on the device |
| Phone OTP sign-in (SMS) | SMS beyond a small free allowance is billed, and may need Blaze | Google sign-in only. Customers without Gmail are managed by the owner | REQUIRED if customers without Gmail must log in themselves. Otherwise OPTIONAL | Before inviting non-Gmail customers | DEFERRED (flag off) |

## B. Needs a paid service outside Firebase

| Feature | Paid item | Free alternative used now | Marking | Do it when |
|---|---|---|---|---|
| Sending WhatsApp bills automatically to all customers | WhatsApp Business API provider | wa.me link, one customer at a time ("Bulk send one by one") | OPTIONAL | When a vendor has more than a few hundred customers |
| Payment gateway (automatic payment confirmation) | Gateway fees and approval | Direct UPI plus "I have paid" and owner confirmation | OPTIONAL | If owners want automatic confirmation |
| Custom domain (for example doordelee.app) | Domain purchase, yearly | Free Firebase Hosting address | OPTIONAL | Before public launch if you want a branded address |
| Play Store listing (installable app listing) | One-time Google developer fee | Install the PWA from the browser | OPTIONAL | Only if you want a store presence |
| Error and crash monitoring beyond free tiers | Monitoring service | Browser console and manual testing | OPTIONAL | After launch, if bugs are hard to find |
| Email or SMS fallback for alerts | Email or SMS provider | None | OPTIONAL | Not planned |

## C. Costs that appear as you grow (no upgrade needed, but watch them)

| Item | Why | What to do |
|---|---|---|
| Firestore free daily limits (50K reads, 20K writes, 20K deletes a day; 1 GiB stored; 10 GiB egress a month; checked 2026-12-21) | When exceeded Firestore stops until the quota resets (midnight Pacific, about 12:30 or 13:30 IST) | Estimates, heaviest screens and guardrails in docs/FREE_PLAN_BUDGET.md (Phase 2 Step 1). About 5 vendors of 200 customers fit only after Step 2 removes the dashboard ledger scan. Paid route: Blaze, LATER item 10b |
| Hosting bandwidth and storage free limits | A 3 MB app downloaded often adds up | Split the bundle, cache well, check usage monthly |
| Google Drive free space (15 GB per account) | Backups are stored on the owner's own Drive | Keep the last 30 daily and 12 monthly backups only |

## D. Free things you still must do before launch (no payment)

- Separate production Firebase project, so test data never mixes with real data.
- Security rules tests passing in CI before any real user.
- A budget alert, if you ever turn on Blaze.
- Paste the final firestore.rules and indexes in the console.
- Turn on the Google Drive API for the project (for backups).

## E. How to read this file

Each time a feature is built with a free alternative, update its Status and add what the free version gives up.
If a REQUIRED item is still DEFERRED when you reach its milestone, decide: upgrade, accept the free alternative, or drop the feature.
