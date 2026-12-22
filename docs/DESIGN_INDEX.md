# Design index (one row per artboard)

> **Colours changed on purpose (2026-12-22):** every PNG here shows the old green palette. The app now defaults to the Indigo theme and offers six more (see docs/TOKENS.md, "Theme change"). Layout, sizes, radius and behaviour in these boards still apply; **do not match the PNG colours**. New screen: Appearance (`/appearance`, no PNG): theme swatches, Light / Dark / System, live preview.

Read only the rows for the current step. Open a PNG only for the screen being built. Never read design/html whole.

- m = mobile 390 px, d = desktop 1440 px.
- Step codes: P2S1 to P2S8 are Prompt 2 steps, P3S1 to P3S7 are Prompt 3, P4 is Prompt 4.
- ★ marks boards already in the new DS style (TD_*). Restyle every other board to TD_* patterns.
- TD_m, Dashboard, LogoM and AR_d were re-rendered from HTML because their exports were blank.

| Board | m/d | Shows | Key states | Step | Twin |
|---|---|---|---|---|---|
| DS | d | Design system: colours, type, buttons, chips, inputs, stepper, delivery card, sheet, toast, sync, empty state (light and dark) | light, dark, focus, error, disabled | P2S1 | — |
| LogoD | d | Logo sheet: full logo, white, icon, mono, 512 app icon, favicons, tagline "Daily delivery, at your door" | variants | P2S1 | LogoM |
| LogoM | m | Logo sheet (mobile): full logo, white, icon, app icon, favicons, header lockup | variants | P2S1 | LogoD |
| Welcome | m | Sign-in plus role choice (I deliver / I receive), language chips | role selected | P2S2 | — |
| X1 | m | Join a vendor by invite: code card, name, society, flat (add wing) | filled code | P2S2 | — |
| W1 | m | Wizard 1/7 Business: name, owner, phone, WhatsApp-same toggle, UPI ID, language, currency | empty | P2S3 | — |
| Setup | m | Wizard 2/7 Items: template chips, recurring/on-demand, pack size and rate rows, own item with units, custom unit | selected chips | P2S3 | IT_d |
| IT_d | d | Wizard items, desktop, with left stepper nav | — | P2S3 | Setup |
| CU_m | m | Custom unit bottom sheet: name, quick picks, bill label | empty | P2S3 | CU_d |
| CU_d | d | Custom unit dialog | empty | P2S3 | CU_m |
| W3 | m | Wizard 3/7 Areas: society or houses toggle, name, "+ Add wing / building", route-order drop zone | no wings, empty route | P2S3 | AR_d |
| AR_d | d | Wizard areas, desktop | empty | P2S3 | W3 |
| W4 | m | Wizard 4/7 Delivery: days, time window, cutoff and "applies to", morning/evening shift toggles | Sun off | P2S3 | — |
| W5 | m | Add customer (flat): manual/import/invite tabs, society, wing (hidden if none), flat, default order, schedule chips, previous dues | duplicate-flat warning | P2S3, P2S4 | AC_d |
| AC_h_m | m | Add customer (house or plot): area, house no, address or landmark | House tab | P2S4 | AC_d |
| AC_d | d | Add customer, desktop, two columns | duplicate warning | P2S4 | W5 |
| W6 | m | Wizard 6/7 Staff: helper name and phone, WhatsApp invite, route checkboxes | invite pending | P2S3 | — |
| W7 | m | Wizard 7/7 Review: summary rows with Edit, join code share, open dashboard | complete | P2S3 | — |
| TD_m ★ | m | Today light: brand header, sync, hero "Load the van" (items, progress), filter pills, collapsible societies, delivery rows, undo toast, 5-tab nav | pending, delivered, not delivered, changed, swipe-reveal | P2S5 | TD_d |
| TD_m_dk ★ | m | Today, dark | same as TD_m | P2S5 | TD_d_dk |
| TD_d ★ | d | Today desktop: sidebar, Ctrl+K, hero, data table, multi-select bar, right detail panel (steppers, dues, recent) | row selected, 3 selected | P2S5 | TD_m |
| TD_d_dk ★ | d | Today desktop, dark | same as TD_d | P2S5 | TD_m_dk |
| Today | m | Old Today: item filter, route filter, take over route, mark all per society, "Skipped today" collapsed, extra badge | old style | P2S5 (behaviour only) | — |
| D1 | m | Delivery exceptions: partial qty, not delivered reasons, extra item, mark as planned | reason selected | P2S5 | — |
| X4 | m | Offline Today: offline banner, "6 waiting to sync", saved-on-phone note | offline | P2S5, P2S8 | — |
| D6 | m | Staff Today: helper banner, route load, assigned societies, deliver / not delivered / undo | delivered by helper or owner | P2S5, P3S2 | ST_d |
| ST_d | d | Staff Today, desktop, sidebar with Today only | — | P2S5, P3S2 | D6 |
| SR_m | m | Staff reason sheet: 4 reasons, note required for Other | Door locked selected | P2S5 | SR_d |
| SR_d | d | Staff reason modal | — | P2S5 | SR_m |
| Customers | m | Customer list: search, filter chips (dues, paused, society), cards with status pills, call, WhatsApp bill | paid, partial, pending, paused | P2S4 | — |
| D2 | m | Customer detail: month calendar, actions (plan, payment, WhatsApp bill, pause, delete) | day states | P2S4 | — |
| D3 | m | Record payment: amount, quick fill, cash/UPI, date, note, balance after | Full selected | P3S2 | — |
| Dashboard | m | Dashboard: today/week/month, earned, delivered/pending/skipped, qty per item, 7-day chart, collections, top dues, needs attention | — | P2S7 | — |
| D5 | m | Attention inbox: payments, not received, changes, join requests | 4 tabs | P2S7, P3S2, P3S4 | — |
| Bill | m | WhatsApp bill: summary with previous dues, message preview, send, PDF, record payment | — | P2S7, P3S3 | BW_d |
| BW_d | d | WhatsApp bill, desktop, two columns | — | P2S7, P3S3 | Bill |
| D4 | m | Bulk send bills: progress, up next, open WhatsApp, skip, mark sent | sent, waiting | P3S3 | — |
| PDF | A4 | Bill PDF: header, customer, previous dues by month, lines, skipped, total, UPI QR | — | P3S3 | — |
| OC_m | m | Owner confirm payment: claim details, UTR, oldest-first allocation preview | claimed | P3S2 | OC_d |
| OC_d | d | Owner confirm payment, desktop | — | P3S2 | OC_m |
| CustomerHome | m | Customer home: all-vendors today strip, vendor switcher, tomorrow card (stepper, skip, cutoff), month so far, pay | skipped, minimum qty | P2S6 | CHO_d |
| CHO_m | m | Customer home with offer cards, mute offers | — | P3S6 | CHO_d |
| CHO_d | d | Customer home with offers, desktop top nav (Home, Calendar, Bills, Offers, Profile) | — | P2S6, P3S6 | CHO_m |
| C1 | m | Customer calendar: colour legend, day detail, "Not received?" | not-delivered day | P2S6 | — |
| C2 | m | Customer bills (old; use BC_m layout) | paid chips | P3S1 | BC_m |
| C3 | m | Pause range: dates, resume date, pause all vendors | all-vendors expanded | P3S4 | — |
| C4 | m | Change regular plan from a date, one-time order, contact vendor after cutoff | locked after cutoff | P3S4, P4 | — |
| C5 | m | Not received: reason chips, note, send to vendor | — | P3S4 | — |
| C6 | m | Profile and vendors: vendor list, join code, language, switch to my business, sign out | — | P2S6 | — |
| BC_m | m | Bill with previous dues: total, dues by month, current lines, skipped, payments applied, pay, I have paid | — | P3S1 | BC_d |
| BC_d | d | Bill with previous dues, desktop | — | P3S1 | BC_m |
| C7 | m | Pay with QR and Copy UPI ID (iPhone) | — | P3S2 | PQ_d |
| PQ_d | d | Pay with QR and Copy UPI ID, desktop | — | P3S2 | C7 |
| PA_m | m | Android UPI app chooser sheet over the bill | — | P3S2 | — |
| PP_m | m | I have paid form: amount, UTR (optional), date | — | P3S2 | PP_d |
| PP_d | d | I have paid, desktop, with "what happens next" | — | P3S2 | PP_m |
| NTF_m | m | Notifications: all / offers / delivery and bills tabs, unread, mute offers | unread | P3S6 | NTF_d |
| NTF_d | d | Notifications, desktop | — | P3S6 | NTF_m |
| X2 | m | Push notification examples (customer and owner) | reference | P3S6 | — |
| X3 | m | Add to Home Screen prompt (iPhone) | — | P3S6 | — |
| OFC_m | m | Create offer: title, message, image, item, offer text, valid till, audience, reach, send now or schedule, preview | schedule | P3S6 | OFC_d |
| OFC_d | d | Create offer, desktop (owner nav includes Offers) | — | P3S6 | OFC_m |
| OFL_m | m | Offer list and results: all/active/scheduled/expired, seen and ordered counts | 3 statuses | P3S6 | OFL_d |
| OFL_d | d | Offer list, desktop | — | P3S6 | OFL_m |
| OFD_m | m | Offer detail (customer): Order creates a one-time order, mute | — | P3S6 | OFD_d |
| OFD_d | d | Offer detail, desktop | — | P3S6 | OFD_m |
| S1 | m | Settings menu: profile, items, areas, delivery, offers, holidays, staff, profit, notifications, language, backup, switch role, sign out | — | P2S3, P2S8 | — |
| S2 | m | Rates and rate history: pack size, new rate, effective from, day-specific toggle | current tag | P3S1 | — |
| S3 | m | Holidays and out of stock | toggle on | P3S4 | — |
| S4 | m | Purchase cost and profit | — | P4 | — |
| S5 | m | Backup and restore: stale warning, nightly, keep policy, list, preview, download, restore from file | stale >2 days | P3S5 | BK_d |
| BK_d | d | Backup and restore, desktop, with preview panel | — | P3S5 | S5 |
| BP_m | m | Backup preview: counts, impact since backup, sample customers | — | P3S5 | — |
| RS_m | m | Restore confirmation: type RESTORE, safety backup note | disabled until typed | P3S5 | RS_d |
| RS_d | d | Restore confirmation, desktop | — | P3S5 | RS_m |
| S6 | m | Language and notification toggles, Add to Home Screen help | — | P3S6, P4 | — |
