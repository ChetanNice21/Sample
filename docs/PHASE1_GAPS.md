# What Phase 1 does not cover yet

Written at the end of Prompt 2 (2026-12-21). Items already explained in `docs/LATER.md` are only named here.

## From the brief: later phases
- **Money:** bill ledger entries and month close, payments, UPI deep link and QR, "I have paid" and owner confirmation, PDF bill with UPI QR, bulk send (D4), `sentAt`, rate history UI and day-specific rates, previous-dues allocation UI for the customer (BC_m, Bills tab is a placeholder), "Pay now" (disabled).
- **Customers:** change plan and one-time order from the customer app (C4), "Not received" complaints (C5) and the owner side (D5 inbox), holidays, owner-set pauses, import and export (CSV, Excel), backup and restore.
- **Phase 3:** offers and the Offers tab, push notifications (FCM), staff route takeover, All vendors summary, profit and item costs, Hindi and Marathi, optional extra fields per item.
- **Server work (needs Functions, LATER 4, 7-10):** customer cutoff on server time, tomorrow's sheet at cutoff, month-close bills, per-vendor summaries, sample-data cleanup, join-code rate limits (App Check).
- **Sign-in:** phone OTP and auto-link by verified phone (LATER 5, 6); customers join by code, link or owner approval only.
- **Platform:** Firebase Storage (logos, backups), Hosting and production project, Analytics, real iPhone test.

## From the design: not matched
- Settings is a placeholder ("Settings arrive in Phase 2"); rates cannot be edited after the wizard.
- Mobile bottom bar keeps Billing (plan), not Dashboard as drawn; Dashboard desktop has no board (two columns used).
- Today: the Step 5 design gaps listed in `docs/PROGRESS.md` section 4 (staff hero and ST_d desktop layout, Ctrl K search, sort arrows, Columns menu, sidebar badges, Hindi subtitle, dark boards TD_m_dk and TD_d_dk not compared).
- Welcome language chips hidden; "Add custom field" hidden; wizard step 5 has no board; X1 wing dropdown has no board.
- Customer app: bell and offer cards, Offers nav item, "Not received" button on the calendar.

## Not verified
- Security rules tests have never run (BLOCKER in `docs/PROGRESS.md`); no GitHub remote yet.
- No flow has been tried end to end with a signed-in account (wizard, Today, staff, customer, dashboard, bill); screens were checked with sample data only, light mode at 390 and 1440. Dark mode is token-based (no raw colours in screens) but not screenshotted for every screen.
- Offline marking is built on Firestore's persistent cache but has not been tested on a real phone.

## Fixed in Phase 3 Step 2 (2026-12-22)
- Staff hero (two columns of load only, no counter or progress), dark brown helper banner with light text (new `banner` tokens, light and dark), ST_d desktop layout (sidebar with Today, wide cards, chips right of the hero, Synced chip beside the title), society sections per area and wing, "Delivered by Ramesh / the owner / a colleague" lines.
- Staff route takeover by the owner, change history, per-helper invite links (this file's "Take over a staff route" and LATER 25).
- Still off from ST_d/D6: Chip shows a check icon the design does not; the design's hero shows pack counts ("4 Curd 400 g") where ours shows quantity and unit; the order of done cards differs (ours: pending first, then by flat).

## Fixed in Phase 3 Step 4 (2026-12-22)
- Add customer now has the design's tabs (Add manually, Import) and an Import screen; Settings has Export data. "Import and export (CSV, Excel)" from the brief is built. Still off: the third tab, Invite, is not on the tab bar (the join code is in Settings); no board exists for the import and export screens, they use the shell styles.

## Fixed in Phase 3 Step 6 (2026-12-22)
- Welcome language chips work (English, Hindi, Marathi) and the hint "stays in English" is gone; W1 chips set the bill language. Hindi and Marathi screens exist for every owner, staff and customer screen. Still not checked in hi/mr: Today, Customers, Billing and customer screens at 390 and 1440 (need a signed-in session).

## Fixed in Phase 3 Step 7 (2026-12-22, design polish)
- Dark boards (TD_m_dk, TD_d_dk) compared; all other screens checked in dark. Bulk send D4, Billing chips and rows, customer Bills (BC_m), backup preview and restore confirmation (BP_m, RS_m, RS_d), owner Offers on desktop, the Not received sheet, offer audience control at 390, staff screens, and Hindi/Marathi layouts of Today, Customers, Billing and the customer screens were checked with sample data and fixed (details in docs/PROGRESS.md, Step 7). Flat Today society rows, full-bleed hero and "Morning route", Settings icon tiles and sidebar footer are done.
- Not done (features, see PROGRESS Step 7): Ctrl K search, sort arrows, Columns menu, sidebar badges and collapse, Hindi subtitle on Today.
