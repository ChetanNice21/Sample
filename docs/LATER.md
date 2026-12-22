# Skipped or switched off (do later)

Everything deliberately left out, switched off or simplified so far. Each item: **What**, **Why skipped**, **When**, **How**.
Remove an item once it is done. Linked from the top of docs/PROGRESS.md.

> **Paid plans:** every feature that needs a paid plan or service, with its free alternative, REQUIRED/OPTIONAL and status: [docs/PAID_FEATURES.md](PAID_FEATURES.md). Free-plan read and write budget: [docs/FREE_PLAN_BUDGET.md](FREE_PLAN_BUDGET.md).

## Must do before real users

### 1. Run the security rules tests
- **What:** tests/rules (Firestore and Storage rules) have never run.
- **Why skipped:** the Firestore emulator needs Java, and Java will not be installed on the dev Mac.
- **When:** as soon as the repo has a GitHub remote; at the latest before Step 5 (Today).
- **How:** push to GitHub; `.github/workflows/rules-tests.yml` runs `npm run test:rules`. Check the staff `where("areaId", "in", …)` query first, then the join-flow tests. Fix the rules, then say clearly that `firestore.rules` changed so it is pasted into the console again.

### 2. Separate production Firebase project
- **What:** only one project (`doordelee`) exists, used for development.
- **Why skipped:** not needed until launch.
- **When:** before the first real vendor.
- **How:** see [docs/DEPLOY.md](DEPLOY.md); in short, create a second project (Firestore in asia-south1, Google sign-in), paste the same rules, add the `members.uid` collection-group index, and use a separate `.env.production`. Add a `prod` alias to `.firebaserc`.

### 3. Rate limit or App Check on join codes
- **What:** without Cloud Functions, any signed-in user can try `joinCodes/{code}` lookups as often as they like. Six-digit codes can be guessed.
- **Why skipped:** Phase 1 runs without Functions (no service-account key, no CLI login).
- **When:** Phase 2 (when Functions return), at the latest before wider launch.
- **How:** turn on Firebase App Check (reCAPTCHA Enterprise) for Firestore, and/or move lookups back to the `checkJoinCode` callable, which already rate-limits per uid and IP. Owner approval still blocks a guessed code from leaking any data beyond the vendor name and area list.

## Switched off by a flag

### 4. Cloud Functions (`VITE_ENABLE_FUNCTIONS=false`)
- **What:** `functions/` (`syncProfile`, `createJoinCode`, `checkJoinCode`, `redeemJoinCode`, rate limits) exists but is not called.
- **Why skipped:** the user chose no service-account key and no Firebase CLI login, so the local emulator cannot reach the real Firestore, and deploying needs the CLI and the Blaze plan.
- **When:** Phase 2 (month-close bills, backups and push need a server).
- **How:** decide on credentials and deploys (CI with a deploy key in GitHub secrets is one option). Reconcile `functions/src/join.ts` with `app/src/lib/join.ts` first: the functions write an older joinCodes shape (no `businessName`, no `areas`, and no join requests). Bundle functions (or publish `shared`) before they import `@doordelee/shared`, because Cloud Build installs the functions folder alone. Then set the flag to true.

### 5. Phone OTP sign-in (`VITE_ENABLE_PHONE_AUTH=false`)
- **What:** the phone buttons and sheets on Welcome and Join are hidden. The OTP code is kept.
- **Why skipped:** SMS costs, and phone auth beyond the free tier needs the Blaze plan.
- **When:** before wider launch.
- **How:** check SMS pricing and Blaze, enable the Phone provider, add test numbers, set the flag to true, and test sign-in on a real phone.

### 6. Auto-link customers by verified phone
- **What:** an owner adds a customer's phone, and the customer is linked automatically when they sign in with that phone by OTP.
- **Why skipped:** it needs both phone OTP (item 5) and `syncProfile` (item 4), because only a server can trust `phoneVerified`.
- **When:** together with items 4 and 5.
- **How:** turn both flags on. The rules already block clients from setting `phoneVerified`. Add the `customers.phone` collection-group exemption from `firestore.indexes.json` in the console. Never link by an unverified phone.

## Functions work done another way in Phase 1

### 7. Daily summaries (`dailySummaries/{date}`)
- **What:** per-vendor daily totals, meant to be written by a function trigger.
- **Why skipped:** no Functions in Phase 1.
- **When:** Phase 2 with Functions.
- **How:** Phase 1 Today totals come from listening to today's deliveries only (one record per delivery, never a shared running total). The owner's device rewrites `dailySummaries/{date}` (counts, load, delivered quantity per item and `earnedPaise`, priced with that day's rates) a few seconds after changes settle, and the dashboard reads those docs. A day whose Today was never opened on the owner's device has no summary. In Phase 2 a trigger writes the same doc.

### 8. Cutoff for customer changes: move to a callable in Phase 2 (optional)
- **What:** Step 6 enforces the cutoff in `firestore.rules` (`cutoffOpen`, using `public/profile` and fixed IST). It works without Functions.
- **When:** Phase 2, only if rules limits bite (pause length and quantity are not checked in rules; `profile.tz` is ignored).
- **How:** a callable that validates with server time and the business timezone, then writes; remove the customer write rules.

### 8b. Pause length and change quantity limits are only enforced in the app
- **What:** the 90-day pause limit and the 20-pack change limit are checked by the app (and `applyOrderChange`), not by `firestore.rules`. A modified client could write a longer pause or bigger quantities. The cutoff itself is enforced in the rules.
- **Why skipped:** the rules language cannot compare dates and loop over lines cheaply; harm is small (it only affects that customer's own deliveries, and the owner sees every change).
- **When:** with item 8 (callable that validates with server time), or earlier if abuse shows up.
- **How:** move customer writes to the callable, or add `request.resource.data` checks for `to`-`from` length and each line's `qty` in the `pauses` and `orderChanges` rules, then tell the owner the rules changed so they are pasted again.

### 9. Tomorrow's day sheet at cutoff
- **What:** a scheduled function was to build tomorrow's deliveries at cutoff.
- **Why skipped:** no Functions in Phase 1.
- **When:** Step 5 builds the client version; Phase 2 adds the scheduled one.
- **How:** the owner's device builds the sheet from cached plans with deterministic IDs (`{date}_{customerId}`), so replays are idempotent.

### 10. Cleaning up a sample business with Functions
- **What:** the sample business is deleted page by page from the owner's device.
- **Why skipped:** no Functions in Phase 1. It works, but a very large sample would be slow offline.
- **When:** Phase 2 with Functions (optional).
- **How:** a callable that recursively deletes the business tree.

## Hidden in the UI

### 11. Vendor name before sign-in on X1
- **What:** the design shows "Join Sharma Dairy" before the sign-in buttons. The app shows it only after sign-in.
- **Why skipped:** a code lookup needs sign-in (rules allow `get` for signed-in users only).
- **When:** with Functions (item 4), if wanted.
- **How:** use the rate-limited `checkJoinCode` callable, which works before sign-in.

### 12. Full attention inbox (D5)
- **What:** D5 (payments, not received, changes, join requests).
- **Why skipped:** a small pending-requests list in Step 4 covers joining until then.
- **When:** Step 7 (with the dashboard); payment and not-received tabs in Phase 2.
- **How:** D5 replaces the Step 4 list and reuses `approveJoinRequest` / `rejectJoinRequest`.

### 13. Languages (Hindi, Marathi) and the Welcome language buttons
- **What:** language buttons on Welcome and S6, and translated UI.
- **Why skipped:** Phase 3 in the brief.
- **When:** Phase 3.
- **How:** i18next (pinned) with `en`, `hi`, `mr`. Show the Welcome buttons only once translations exist. The fonts already include Devanagari.

### 14. Offers tab (done in Phase 2 Step 6)
- **What:** the 5th owner tab. Now visible; see item 37 for what offers still lack.

### 15. "Add custom field" on items
- **What:** the design's custom field button.
- **Why skipped:** not in the brief (user decision).
- **When:** Phase 3, as "optional extra fields per item (for example brand or fat %)".
- **How:** see PLAN.md §7 item 9.

### 10b. Firestore beyond the free daily quotas (Blaze)
- **What:** the app stays inside Spark's 50K reads, 20K writes and 20K deletes a day for the whole project (all vendors together); past that, Firestore stops until the quota resets (about 12:30 or 13:30 IST). Phase 2 Step 1 cut whole-vendor reads (customer list, sheet build, dashboard cache, summary writes).
- **Why skipped:** free resources only (user decision, Phase 2).
- **When:** when docs/FREE_PLAN_BUDGET.md's estimate passes about 70% of a limit, or the console shows quota errors. Roughly more than 4 vendors of 200 customers each until Step 2 removes the dashboard ledger scan.
- **How:** Blaze with a budget alert (reads are billed per 100K beyond the free allowance); or move derived work (tomorrow's sheet, summaries, dues totals) to Cloud Functions so one server pass replaces per-device reads.

## Platform and setup

### 16. Cloud Storage (backups, offer images, logos)
- **What:** `storage.rules` exists; no bucket is in use.
- **Why skipped:** new Storage buckets need the Blaze plan, and nothing in Phase 1 uses Storage.
- **When:** only for offer images and logos now (backups go to the owner's Google Drive since Phase 2 Step 7).
- **How:** upgrade to Blaze with a budget alert, create the bucket in asia-south1, paste `storage.rules` in the console.

### 17. Push notifications (FCM)
- **What:** web push and the VAPID key.
- **Why skipped:** Phase 2.
- **When:** Phase 2, Step 6.
- **How:** add `firebase/messaging/sw` to `app/src/sw.ts`. Check the current API (`getToken` vs `register()`/`onRegistered`). Fill `VITE_FIREBASE_VAPID_KEY`. Test on iOS 16.4+ as an installed PWA.

### 18. Hosting and production sign-in
- **What:** the app is not deployed. Google sign-in uses a popup.
- **Why skipped:** dev runs locally.
- **When:** before launch.
- **How:** deploy to Firebase Hosting (CI or console). Set `authDomain` to the app's own domain and use redirect sign-in on mobile (needed for iOS Safari).

### 19. Firebase Analytics
- **What:** the console snippet included Analytics (`measurementId`).
- **Why skipped:** not part of the fixed stack.
- **When:** only if the user asks for it.
- **How:** add `firebase/analytics` with consent; keep it out of offline-critical paths.

### 20. Libraries not installed yet
- **What:** recharts, @tanstack/react-table (v9 is a new major), qrcode, xlsx, i18next.
- **Why skipped:** not needed by Steps 1–2.
- **When:** the step that first uses each one.
- **How:** install with an exact version (`.npmrc` has `save-exact`), then check that typescript-eslint and React 19 support it.

### 21. Bundle size
- **Done in Phase 3 Step 8 (2026-12-22):** Firebase out of the first download, English text split, Devanagari fonts only
  when used, vendor chunks, service worker caps (docs/PERFORMANCE.md). Welcome: Lighthouse 70 to 88 on slow 4G, largest
  paint 0.99 s on typical 4G.
- **Still open:** (a) the Firestore SDK (174 KB gzip) is needed by every signed-in screen; the Firestore lite build has no
  offline cache or listeners, so it does not fit. (b) The precache stays complete (about 0.9 MB per device, once) so
  every screen works offline after an update. (c) On Lighthouse's slow-4G preset the first paint is 2.7 to 3.9 s; React,
  the router and i18next (117 KB gzip) set the floor. (d) Motion could move to `LazyMotion` (about 10 KB). (e) Signed-in
  screens were compared by download size only (Google sign-in cannot be automated in Lighthouse); measure Today on a
  real phone (Chrome remote debugging, Performance panel) before launch.
- **When:** before launch for (e); the rest only if real phones show a slow first screen.

### 22. Real iPhone test
- **What:** sign-in, Firestore persistence and push on iOS.
- **Why skipped:** needs a device and a deployed HTTPS build.
- **When:** after Hosting (item 18).
- **How:** install the PWA on iOS 16.4+, test offline marking, eviction (X3 prompt) and push.

### 23. Drag to reorder areas
- **What:** the wizard's route order uses up/down buttons. The design shows a drag handle.
- **Why skipped:** no drag-and-drop library in the fixed stack.
- **When:** Phase 3 polish.
- **How:** pointer-event drag with Motion's `Reorder`, keeping the buttons for keyboard users.

### 24. Day-specific rates in the wizard
- **Done elsewhere (Phase 2 Step 2):** day-specific rates live in Settings > Items and rates (S2): `rates.weekdays` (ISO 1-7) wins over the normal rate on those days; a `cleared` doc ends one. The wizard still edits only the normal rate (it ignores day rates).
- **Left:** nothing, unless owners ask for the Sunday price inside the wizard.

### 25. Per-helper staff codes
- **Done (Phase 3 Step 2):** every helper gets their own single-use link (7 days, revocable in Settings > Helpers and routes); the route set for that invite is applied on approval, matched by the code, never by a typed phone or name. Old invites that used the shared code still match by name.
- **Left:** nothing. The shared business-wide staff code is no longer created.

### 25b. Helpers, takeover and change history (Phase 3 Step 2)
- **Limits:** the route order is per helper (the order of their `areaIds`); the owner's Today still sorts by the area route order. A helper's marks stop for a takeover only after their phone syncs (offline marks made before the takeover still arrive; the rules refuse them only if sent after). The history is a log per change (bulk marks are one record for up to 400 deliveries, not one each); it keeps no copy of old quantities. Helpers see "the owner" or "a colleague" on someone else's mark, never a name.
- **Later:** drag to reorder (item 23); a "who covered" line on the day summary.

## Ledger and billing (Phase 2 Step 2)

### 26. Past-month delivery edits after a month is closed
- **What:** a closed month's bill is a stored doc plus one ledger entry. Editing a delivery of that month afterwards does not change the bill.
- **Why skipped:** PLAN wants an automatic adjustment entry and a changeLog row, written by a trigger (Cloud Functions, not on the free plan).
- **When:** with Functions, or a client hook in Today's edit path (Phase 2 Step 4 "not received" work is the natural place).
- **How:** for now the owner adds an "Extra charge" or "Discount" on the customer (Due or correction). Later: on an edit of a delivery dated ≤ `closedThrough`, write `adj_` = new amount − old amount for that month, plus a changeLog row.

### 27. Customer Bills tab, month-by-month part (BC_m, BC_d)
- **Done (Phase 2 Step 4):** the Bills tab now shows previous unpaid dues month by month (from the customer's dues cache), the latest closed month's lines and skipped days (one stored bill read) and "Previous unpaid X + month Y".
- **Left:** "Payments applied" as dated rows ("5 Dec · UPI, applied to October") needs ledger reads, so only the advance credit is mentioned; the card shows only the latest closed month (older months appear as dues); an open month's deliveries are not shown until the owner closes it. BC_d (desktop) uses the same single column in the customer shell.

### 28. Month close is manual
- **What:** the owner taps "Close <month>" on the Billing tab. Until then, the current month's bill warns that last month is missing from previous dues, and the dashboard's Outstanding lacks last month's charges.
- **Why skipped:** a scheduled close needs Cloud Functions (PAID_FEATURES section A).
- **When:** with Functions.
- **How:** the same `closeMonth` logic in a scheduled function on the 1st (business timezone); keep the deterministic ids so a manual close and the job never double-bill.

## Payments (Phase 2 Step 3)

### 29. UPI app icons on Android (PA_m)
- **What:** PA_m shows a "Pay with" sheet with GPay, PhonePe, Paytm and BHIM icons. The app has one "Pay with a UPI app" button that opens the standard `upi://pay` link; Android then shows its own list of installed UPI apps.
- **Why skipped:** app-specific links (`tez://`, `phonepe://`, `paytmmp://`) change without notice and fail when the app is not installed; the system chooser always lists exactly the installed apps.
- **When:** only if testers find the system chooser confusing.
- **How:** a BottomSheet with Android intent links per app (`intent://pay?...#Intent;scheme=upi;package=...;end`), falling back to the plain `upi://` link.

### 30. Same payment claimed twice with and without a UTR
- **What:** claim ids are deterministic (`{customerId}_u{UTR}`, or `{customerId}_{day}_{amount}` without a UTR), so a double tap, a retry or an offline replay can never make a second claim. But if a customer first sends a claim without the UTR and later the same payment with the UTR, those are two claims; the owner sees both and must reject one.
- **Why skipped:** telling them apart needs a read of the customer's other claims on the confirm screen (more reads) or a server check.
- **When:** if owners report double confirmations.
- **How:** on the confirm screen, read the customer's claims with the same `paidOn` (one small query) and warn "a claim of ₹X on this day was already confirmed".

### 31. Claims from customers without the app
- **What:** the WhatsApp "Pay now" link (`/pay?pa=&pn=&am=&v=`) works without sign-in (QR, deep link, Copy UPI ID). "I have paid" needs the app, because a claim must come from the linked customer. Customers without the app send the UTR on WhatsApp and the owner records the payment (D3).
- **Why skipped:** an unauthenticated claim would let anyone with the link write into a vendor's data.
- **When:** with phone OTP sign-in (PAID_FEATURES, section A) or Cloud Functions.
- **How:** a callable function that checks a signed, per-bill token in the link and writes the claim.

### 32. Pay link carries the UPI ID in the URL
- **What:** the "Pay now" link holds the vendor's UPI ID, name and amount, so the /pay page needs no read. Someone could forward a hand-edited link with another UPI ID (the page shows the UPI ID clearly, and readPayLink rejects malformed values).
- **Why skipped:** a server-signed link needs Cloud Functions; a Firestore lookup would need sign-in.
- **When:** with Functions.
- **How:** sign the link (HMAC in a function) or look up `public/profile` through a callable.

## Bills and sending (Phase 2 Step 4)

### 33. PDF is the browser's print dialog
- **What:** "Download PDF" opens the print dialog with a print-only A4 page; the owner chooses "Save as PDF". No PDF file is produced by the app, and WhatsApp cannot take an attachment from a wa.me link.
- **Why skipped:** a PDF library or server-made files are outside the free, no-library plan (PAID_FEATURES section B).
- **When:** if owners find the print dialog confusing, or with Functions and Storage.
- **How:** generate the PDF on a function and send a download link in the message.

### 34. Bulk send covers closed months only, and "skip" is per session
- **What:** the one-by-one list uses the last closed month's stored bills (needs a bill doc for `sentAt`). An open month is sent from each customer's bill page. Skipped customers come back on reload.
- **Why skipped:** `sentAt` lives on the bill doc; storing skips or open-month sends would need another collection.
- **When:** if owners want to send the current month early.
- **How:** a `billRuns/{month}` doc with sent and skipped customer ids.

### 35. Payment status filter covers loaded customers
- **What:** the Billing status chips (Unpaid, Partial, Payment claimed, Paid) filter the customers already on screen (50 per page, plus the first 20 pending claims). "Dues pending" and "Due 2+ months" still query the server.
- **Why skipped:** Partial and Paid are not stored fields, so a server query needs a new stored `payStatus` kept by every ledger write.
- **When:** if owners have many pages of customers.
- **How:** write `payStatus` with the dues cache in `addEntry`, then filter by query.

### 36. Not received, plan change and holidays: limits (Phase 2 Step 5)
- **What:** (a) A customer plan change keeps the current schedule (days cannot be changed from the customer app) and item and pack ids are not checked by the rules (a list cannot be walked there): the owner's sheet skips unknown items and clamps packs to 20. (b) A one-time order on a day the vendor does not deliver (weekday off) is ignored by the sheet. (c) ~~Double credit~~ fixed in Phase 2 Step 8: a day can be credited only while it is marked delivered (billed), at most what it was billed, and the credit batch stamps `creditId` on the delivery, after which the rules freeze its status, lines and extras (owner and staff; restore keeps such days as they are). Left: if the owner credited by mistake, the fix is an "Extra charge" on the customer (Due or correction), not an edit of the day. (d) Out-of-stock and holiday marks reach customers through their calendar; a WhatsApp notice is shared by hand (no push, see PAID_FEATURES.md). (e) The owner's Holidays screen re-syncs only today's and tomorrow's rows; later days read the holidays when their sheet is built. (f) Cancelling a running pause is not allowed (only before it starts), as the brief says.
- **Why skipped:** no Cloud Functions on the free plan; rules cannot loop over lists.
- **When:** with Functions.
- **How:** Functions to validate plan lines and send push.

### 37. Offers and notifications: limits (Phase 2 Step 6)
- **What:** (a) No images: banners are text, colour and icon (PAID_FEATURES.md, Storage needs Blaze). (b) No push: customers see an offer when they open the app; the owner's "Share on WhatsApp" is the alert. (c) The audience (all, societies, selected customers) is applied by the customer app, not by the rules: a customer of the same vendor who crafts a query can read offers meant for other societies (rules do enforce vendor isolation and the `startsAt` schedule). (d) "Selected customers" is built (picked by name, at most 200 per offer so the offer doc stays small; for more, use Societies or All). Later idea: "By item (customers who buy item X)" as a fourth audience, worked out from current plans; it was built once and removed to follow the brief, and needs one plan read per customer when picked. (e) The notification list is worked out from existing docs (offers, bills, confirmed or rejected payments, holidays with a creation time), nothing is stored; unread and mute live on the device (localStorage), so a new phone starts with everything unread and offers unmuted. The bell counts unread offers only. Cutoff reminders, delivered notices and "cutoff summary" are not listed. (f) "Saw it" is recorded when the banner is on screen or the offer opens, once per device; a customer on two phones is still one doc. (g) The owner's seen and ordered counts need a connection (server count queries). (h) The customer's offers query allows 60 s of clock drift, and "Send now" starts the offer 2 minutes in the past so it shows at once. (i) `reach` is counted when the offer is made (customers on the owner's device, up to 1000) and not updated later. (j) The customer's `startsAt <=` list query must be provable by the rules (`startsAt <= request.time`). Step 8: the app starts the bound a minute back and, if the query is refused (device clock ahead of server time), retries 15 minutes, 12 hours and 3 days back; the listener restarts hourly so offers that start while the app is open appear. Still unproven here (no emulator): if the rules engine refuses every such query, customers see no offers. Check the CI rules test "a linked customer reads started offers only" first; the fallback is to drop the `startsAt` condition from the read rule (scheduled offers then readable early by a crafted query, nothing else).
- **Why skipped:** no Cloud Functions or Storage on the free plan; no emulator here.
- **When:** with Blaze (push, images) or when owners ask for push or images.
- **How:** an FCM function on offer create for push; a "By item" audience; mirror mute and read state into `users/{uid}`.

## Backup and restore (Phase 2 Step 7)

### 38. Backup and restore: limits
- **What:** (a) No backup while the app is closed: "Back up on open" runs once a day when the owner opens the app; the Google access token lasts about an hour and the browser has no refresh token, so it is usually a one-tap banner rather than silent (PAID_FEATURES.md, nightly backup row). (b) The token is kept in localStorage for that hour (per user); an XSS bug could use it, but it only reaches files this app made. (c) Daily backups are built on the previous one: small lists are re-read whole, dated lists for the last 3-7 days, deliveries, ledger, bills, claims, complaints and join requests by `builtAt`/`markedAt`/`editedAt`/`createdAt`/`sentAt`/`decidedAt` since the last backup minus 3 days (`builtAt` minus 1 day since Step 8; a sheet built offline that syncs more than a day late and is never marked or edited waits for the next full backup; a withdrawn join request stays in backups, never restored). A change that sets none of these on an older record (for example the one-time `customerUid` stamp on old ledger entries) waits for the next full backup, which happens when no recent backup is at hand (another device without Drive access, or older than 40 days); there is no "Full backup" button yet. (d) Restore never deletes: records added since the backup stay; ledger, bills and rates are create-only, so changed money records are kept as they are (shown as "kept" in the plan); customers' claims, complaints, one-time orders, offer views, members and join requests are not written (customers or the join flow own them). The design's "will be removed" rows are shown as "stay" (brief and ledger rules win). (e) Another business's backup goes only into a business with no customers, ledger, bills or deliveries; customer links are dropped then (customers join again). (f) A restore writes at most 15,000 docs a day, then pauses for Resume the next day; the unfinished plan lives in this browser's IndexedDB, so Resume works only on the same device. (g) If Drive is not reachable at restore time, the safety copy is downloaded to the device instead and reads everything once. (h) The Excel copy has the last 62 days of deliveries (the JSON has all). (i) Backup files grow with every delivery ever made (no archive yet); after a few years a phone may struggle with the JSON.
- **Why skipped:** no Cloud Functions or Storage on the free plan; no server to hold a refresh token.
- **When:** with Blaze (scheduled backup function to Storage) or when files pass ~20 MB.
- **How:** a scheduled function using the Firestore export API, or a yearly archive file (backup to Drive, then delete old delivery docs within the 20K deletes a day); a "Full backup" button; resumable restore jobs stored in Firestore instead of IndexedDB.


## Multiple vendors per customer (Phase 3 Step 1)

### 39. All vendors summary and Pause all: limits
- **What:** (a) The All vendors strip shows each vendor's month so far as an estimate (delivered days x that vendor's current rates, rounded once), not the ledger; dues per vendor stay on each vendor's Bills tab, never summed. (b) "Pause all" writes one pause per vendor in separate writes, not one batch: if one vendor's cutoff has passed or a write is refused, the others are still paused and the page names the vendor left out; a retry writes only the missing ones (deterministic ids `{customerId}_{from}_{to}`, existing ones are shown as "already paused"). (c) A customer cannot leave a vendor from the app (links are create-only in the rules); the owner removes the customer. (d) Vendor colours repeat after three vendors (tokens vendor-1..3); the switcher scrolls sideways from four. (e) The cross-vendor rules tests have not run (CI only, BLOCKER in PROGRESS).
- **Why skipped:** no Cloud Functions on the free plan; leaving a vendor is not in the brief.
- **When:** if customers ask to leave a vendor, or with Functions.
- **How:** a `leftAt` field on the link (owner or customer may set it once) and a rules change; a server-kept month total per customer with Functions.

## One-time orders and profit (Phase 3 Step 3)

### 40. One-time orders and profit estimate: limits
- **What:** (a) One-time orders in the customer app list only items the vendor flagged on-demand (an Offer "Order" button can still order the offered item, whatever its kind); the rules check the customer's own record, the id, 1 to 20 packs and the cutoff, but not that the item is on-demand or active (a list cannot be walked there; the owner's sheet skips unknown items). (b) Limits are the fixed 20 packs per item per day; there is no stock limit or per-customer daily cap. (c) A one-time order on a day the vendor does not deliver is ignored by the sheet (LATER 37b). (d) Profit: a cost is per item unit or, for an item with one pack size, per pack (decided by the item, not chosen). Lines of other packs of a pack-cost item stay uncosted. (e) Profit uses the cost saved when the day's summary was last written; an older day is not recalculated unless Today is opened for it again, and a day nobody opened has no summary. (f) Days before costs were entered show no profit; the dashboard says how many days it counts. (g) The profit figure is an estimate (revenue minus the cost of delivered quantities), never in bills or the ledger.
- **Why skipped:** a server job (Cloud Functions) would recompute every day and enforce item kind in rules without extra reads; see PAID_FEATURES.md.
- **When:** if vendors want audited monthly profit or per-customer limits.
- **How:** a summary function with a cost history (cost docs with effective dates, like rates); a per-item `maxPacksPerDay` field and a rules check on the item doc.

## CSV and Excel import and export (Phase 3 Step 4)

### 41. Import and export: limits
- **What:** (a) Import only adds new customers: it never edits an existing one, never touches money records except the new customer's own `openingDue` entry, and never creates societies, wings or items (they must exist; the problem file says which are missing). (b) One run adds at most 200 customers (about 4 writes each); a longer file is imported in several runs of the same file (rows already added show as "already a customer"). (c) Duplicates are found by society + wing + flat (or area + house) against the customers read from the societies named in the file (1 read per existing customer, capped at 3,000 per society). Two different people typed with different punctuation in the flat ("3-02" and "302") count as the same flat. (d) One item per row, with one pack size and quantity; more than one item per customer is added from the customer's page. (e) Fixed in Step 5: the rules now refuse changing an existing customer's `createdAt` or `source`, so a whole-doc overwrite (a second device or tab importing the same rows) is refused and the app retries that batch once with only the rows still new; ledger entries were already create-only. Still open: a customer added by hand at the same address between the dry run and the import can be imported a second time (different id); the duplicate check reads only active customers, so a removed customer's address imports as a new customer (by design), unless that customer was itself imported (same id: the row is skipped). Files saved by old Excel as "CSV (Windows)" in a non-UTF-8 code page show Hindi and Marathi names garbled: save as "CSV UTF-8" or use the .xlsx. (f) Import needs a connection (each batch is awaited); export needs one for the count and the reads. (g) Exports cap at 10,000 documents (deliveries at 93 days) per file; bills and payments read the customer list once (cached 5 minutes) for names. (h) The design's third tab, Invite, is not on the Add customer tabs; the join code stays in Settings.
- **Why skipped:** a server import job would allow bigger files and exact write-once rules (Cloud Functions, Blaze); see PAID_FEATURES.md.
- **When:** if vendors have lists over 1,000 customers or share one login on two devices while importing.
- **How:** an import function with a server-side `create` check per row (the rules part is done: Step 5).

## Hindi and Marathi (Phase 3 Step 6)
- **What (42):** (a) AI-written translations need a native review: docs/TRANSLATION_REVIEW.md (regenerate with `node app/scripts/gen-translation-review.mjs`). (b) Still English: messages returned by shared helpers (`creditProblem`, `offerProblem`, `validateBackup`, import row problems, `claimError` source text) and the design-system dev page. (c) Marathi dates use Hindi's patterns with Marathi month and day names (date-fns 4 has no Marathi locale). (d) Hi/mr screens for Today, Customers, Billing and the customer app were not screenshot-compared (need a signed-in session). (e) Done in Phase 3 Step 8: only the shell's English text is in the main bundle; the rest loads with the first screen. (f) Devanagari digits are not offered.
- **Why skipped:** needs a native speaker and a signed-in test run; (b) needs changing shared function results to keys.
- **When:** before launch to Hindi or Marathi vendors.
- **How:** have a speaker edit the JSON files and regenerate the table; return error codes from shared helpers and translate them in the app.

## Final review (Phase 3 Step 9)

### 43. Accessibility left over
- **What:** (c) the desktop Today table's row checkboxes are 20 px (the whole row is also a target); (d) many bottom sheets have a title but no description, and the Vaul drawer has no visible close button (Esc and drag close it); (e) a screen-reader check (TalkBack, VoiceOver) was not run. (a) field borders and (b) the dark switch knob were fixed by the theme work (input-border token, 3:1, tested).
- **Why skipped:** (c)-(d) are low impact; (e) needs real devices.
- **When:** before public launch.
- **How:** (c) wrap the checkbox in a 44 px label; (d) pass a description or `aria-describedby={undefined}`; (e) one pass with TalkBack on Android.

### 44. Owner screens that wait for the server
- **What:** a few owner saves wait for the server on purpose so a refusal is seen (holidays, helpers and routes, import, setup wizard steps, rates, costs). Offline, their button spins until the connection is back (nothing is lost: the write is queued). Marking, payments, claims, credits and adjustments do not wait and work offline.
- **Why skipped:** these are rare settings changes, usually made online; waiting shows a rules refusal at once.
- **When:** if owners report a stuck button while offline.
- **How:** the customer screens' `sendOrQueue` pattern (app/src/lib/offline-write.ts): when offline, do not wait, show "saved on your phone", report a later refusal as a toast.

### 45. Prune change history and archive old deliveries (storage)
- **What:** the change history (`deliveryLog`, one small doc per mark since Phase 3 Step 2) about doubles the number of documents. At 5 vendors of 200 customers the 1 GiB stored-data limit is reached in about 13-18 months (FREE_PLAN_BUDGET section 19).
- **Why skipped:** nothing is near the limit yet; deleting needs a backup first and a clear retention choice.
- **When:** at about 0.7 GiB stored (console > Firestore > Usage), or before a 5th vendor.
- **How:** an owner action "Clean up old records" after a successful Drive backup: delete `deliveryLog` older than 90 days and delivery docs of closed months older than 13 months (their bills are stored), 400 deletes a batch, at most a few thousand a day (20K deletes free). Blaze removes the 1 GiB cap at a small cost (PAID_FEATURES section C).

### 46. Checks that need CI or real accounts
- **What:** (a) the rules tests (tests/rules, including Step 9's "what nobody may do") have never run: no Java here, and they run in GitHub Actions only after a push; (b) the offers query `startsAt <= now` against the rule `resource.data.startsAt <= request.time` with a device clock ahead (the app retries further back); (c) offline: install, go offline, cold start, mark, come back online, on a real Android phone; (d) the service worker update prompt across a real release; (e) a month close, restore and Drive backup on a real vendor account.
- **Why skipped:** needs CI, a real Firebase project session or real phones.
- **When:** the "STOP HERE AND TEST" round (PROGRESS section 3).
- **How:** push to GitHub so `.github/workflows/rules-tests.yml` runs; follow RUNBOOK on real phones.

## Email sign-in and themes (E1, E2)

### 47. Email sign-in: left over
- **What:** (a) sign-up still says "this email already has an account", so an email can be probed there (sign-in and reset do not reveal it); (b) verification and reset emails use Firebase's own sender, which has a daily limit and may land in spam; (c) docs/DEPLOY.md step 3 still says to enable Google only, but production needs Email/Password and enumeration protection too; (d) there is no delete-account feature; (e) nothing was tried in a browser with a real account.
- **Why skipped:** (a) needs a server; (b) custom SMTP may cost money (PAID_FEATURES); (d) was not part of E1; (e) needs the Firebase console setup.
- **When:** (c) and (e) before launch; (b) if emails land in spam; (a) and (d) when needed.
- **How:** (c) edit the DEPLOY step; (e) follow PENDING.md A4; (b) Firebase console > Authentication > Templates > SMTP settings.

### 48. Themes: left over
- **What:** (a) signed-in screens were not checked in the new themes (only Welcome and the design-system page were); (b) the PNGs in design/png still show green, while the default is now Indigo; (c) the installed app's icon and splash colour stay Indigo whatever theme is picked, because the manifest is static; (d) the E1 and E2 texts are missing from docs/TRANSLATION_REVIEW.md; (e) three Playwright files in `.playwright-mcp/` were committed by accident in 12305f3.
- **Why skipped:** (a) needs a signed-in session; (b) and (c) are accepted differences; (d) and (e) were missed.
- **When:** (a) in the test round; (d) before the translation review; (e) any time.
- **How:** (a) PENDING.md A4; (d) `node app/scripts/gen-translation-review.mjs`; (e) `git rm -r .playwright-mcp` and add the folder to .gitignore.
