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
| Push notifications (delivery done, cutoff reminder, bill ready, offers) | Sending push needs a server (Cloud Functions) | In-app notifications list and bell, plus "Share on WhatsApp" for offers | REQUIRED if customers must be alerted when the app is closed. Otherwise OPTIONAL | After Phase 2 test round, if customers miss updates | DEFERRED (Phase 2 Step 6 built the free alternative: customers see offers on Home and in the in-app Notifications list with a bell, worked out from existing documents; the owner's "Share on WhatsApp" on each offer is the alert. Gives up: nothing reaches a customer whose app is closed; unread and mute state live on the phone only; the list has offers, bills, payment decisions and holidays, no cutoff reminders or delivered notices). Phase 2 Step 5 added more things push would tell: "Not received" complaints reach the owner only as a count on the dashboard attention list and the Not received list (no alert while the app is closed); customers learn of a holiday or out of stock from their calendar or a WhatsApp notice the owner shares by hand ("Share out-of-stock notice"); credits for a complaint show on the customer's Not received screen, not as a message |
| Automatic nightly backup while the app is closed | Scheduled job needs Cloud Functions | "Back up now" and "Back up on open" (once a day) to the owner's Google Drive | OPTIONAL. REQUIRED once you have many vendors who forget to open the app | Before real customer data grows | DEFERRED |
| Offer images and logos upload | New Storage buckets need Blaze | Text, colour and icon banners | OPTIONAL | When owners ask for pictures | FREE-ALTERNATIVE BUILT (Phase 2 Step 6). Gives up: no pictures on offers or logos; the owner picks one of 4 colours and 5 icons |
| Cutoff summary sent to owner ("tomorrow's changes") | Scheduled job | Shown as an alert list when the owner opens the app | OPTIONAL | With push notifications | DEFERRED. Tomorrow's changes, plan changes, one-time orders and Not received complaints are on the dashboard attention list and picked up by the sheet when the owner opens the app after the cutoff (Phase 2 Step 5) |
| Scheduled monthly bill creation (month close) | Scheduled job | The owner taps "Close November" on the Billing tab: the device reads the month's deliveries from the server once, writes one stored bill doc and one `bill_` ledger entry per customer (rules pair them, once only) and moves each customer's dues total | OPTIONAL | Only if owners forget to close months | FREE-ALTERNATIVE BUILT (Phase 2 Step 2). Gives up: bills enter dues only when the owner closes the month (until then the current bill warns that last month is missing); closing needs a connection and the app open for a minute (about 1 read per delivery doc of the month, ~6,000 for 200 customers, plus 3 writes per billed customer); a delivery edited after its month is closed is not re-billed automatically (owner adds an extra charge or discount) |
| Dues totals kept by a server trigger | Firestore triggers need Cloud Functions | Each ledger write updates the customer's cached dues (`dues`, `duePaise`, `dueSince`) in the same batch with increments; the customer screen rebuilds the cache from the ledger if it ever differs | OPTIONAL | With Functions, if caches drift often | FREE-ALTERNATIVE BUILT (Phase 2 Step 2). Gives up: "due since" (oldest unpaid month) is set from the device's copy, so two devices writing for the same customer at the same moment can leave it stale until that customer is opened again |
| Limit on guessing 6-digit join codes | Needs server-side attempt counting | Owner must approve every join request, so a guessed code only sends a request | REQUIRED before wide launch (or use longer codes and expiry) | Before public launch | DEFERRED |
| Server-side payment confirmation checks, rate limits, abuse protection | Cloud Functions | Rules and owner confirmation: customers can only create claims (deterministic ids, create-only, amount ≤ ₹10 lakh), never ledger entries; the owner's confirm batch writes the claim decision, one `pay_{claimId}` ledger entry and the dues change together, and the rules pair them so a claim reaches the ledger once | OPTIONAL | When abuse appears | FREE-ALTERNATIVE BUILT (Phase 2 Step 3). Gives up: no limit on how many claims a linked customer sends (each needs owner attention); no check of the UTR against a bank; "I have paid" needs the app and sign-in, customers without it send the UTR on WhatsApp and the owner records the payment; the WhatsApp pay link carries the UPI ID in the URL (not signed), LATER 32 |
| Tomorrow's day sheet and daily summaries built by a server | Scheduled job and triggers need Cloud Functions | The owner's device builds tomorrow's sheet once a day after the cutoff (remembered per device, redone after a customer or plan change) and rewrites `dailySummaries/{date}` 30 s after marks settle, only when it changed | OPTIONAL | With Functions, if owners often skip opening the app in the evening | FREE-ALTERNATIVE BUILT (Phase 2 Step 1). Gives up: no sheet until the owner opens Today after the cutoff; a day never opened on the owner's device has no summary; each build reads every customer and plan version on the device |
| Phone OTP sign-in (SMS) | SMS beyond a small free allowance is billed, and may need Blaze | Google sign-in only. Customers without Gmail are managed by the owner | REQUIRED if customers without Gmail must log in themselves. Otherwise OPTIONAL | Before inviting non-Gmail customers | DEFERRED (flag off) |

## B. Needs a paid service outside Firebase

| Feature | Paid item | Free alternative used now | Marking | Do it when |
|---|---|---|---|---|
| Sending WhatsApp bills automatically to all customers | WhatsApp Business API provider | wa.me link, one customer at a time ("Send bills one by one", D4) | OPTIONAL | When a vendor has more than a few hundred customers. **Status: FREE-ALTERNATIVE BUILT (Phase 2 Step 4).** Gives up: the owner taps through the list (Open WhatsApp, then Mark sent) once a month, about 200 customers = 200 taps; "Bill sent" is the owner's word (`sentAt` on the bill doc), WhatsApp never confirms delivery or reading; works on the last closed month's stored bills only; skipped customers are remembered for the session only |
| PDF bills (server-made file attached to a message) | A server or PDF service to build and host files, plus Storage (Blaze) | The browser's print dialog ("Save as PDF") from a print-styled page with a UPI QR; no PDF library | OPTIONAL | If owners want to attach the PDF to WhatsApp automatically. **Status: FREE-ALTERNATIVE BUILT (Phase 2 Step 4).** Gives up: the owner saves the file in the print dialog and attaches it by hand on WhatsApp (wa.me cannot attach files); looks depend slightly on the browser |
| Payment gateway (automatic payment confirmation) | Gateway fees and approval | Direct UPI plus "I have paid" and owner confirmation | OPTIONAL | If owners want automatic confirmation. **Status: FREE-ALTERNATIVE BUILT (Phase 2 Step 3):** Android `upi://pay` deep link, QR and Copy UPI ID elsewhere, "Pay now" link in the WhatsApp bill (no sign-in, no read). Gives up: the owner confirms every UPI payment by hand against the UTR; dues change only after that; partial amounts are typed by the owner ("Change amount") |
| Custom domain (for example doordelee.app) | Domain purchase, yearly | Free Firebase Hosting address | OPTIONAL | Before public launch if you want a branded address |
| Play Store listing (installable app listing) | One-time Google developer fee | Install the PWA from the browser | OPTIONAL | Only if you want a store presence |
| Error and crash monitoring beyond free tiers | Monitoring service | Browser console and manual testing | OPTIONAL | After launch, if bugs are hard to find |
| Email or SMS fallback for alerts | Email or SMS provider | None | OPTIONAL | Not planned |

## C. Costs that appear as you grow (no upgrade needed, but watch them)

| Item | Why | What to do |
|---|---|---|
| Firestore free daily limits (50K reads, 20K writes, 20K deletes a day; 1 GiB stored; 10 GiB egress a month; checked 2026-12-21) | When exceeded Firestore stops until the quota resets (midnight Pacific, about 12:30 or 13:30 IST) | Estimates, heaviest screens and guardrails in docs/FREE_PLAN_BUDGET.md (Phase 2 Step 1). Step 2 removed the dashboard ledger scan and the per-page ledger reads (stored dues totals), so about 5 vendors of 200 customers now fit on a normal day. Paid route: Blaze, LATER item 10b |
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
