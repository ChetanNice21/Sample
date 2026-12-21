# Free-plan (Spark) budget

DoorDelee runs on Firebase's free Spark plan. This file estimates Firestore use, names the heaviest screens and lists the guardrails every step must follow.
Written in Phase 2 Step 1 (2026-12-21). Update it whenever a step adds a read or write pattern (Step 8 reviews it).

## 1. Spark limits (checked 2026-12-21)

From firebase.google.com/pricing and firebase.google.com/docs/firestore/quotas. Re-check before relying on them: Google changes them.

| Resource | Free limit | Note |
|---|---|---|
| Firestore stored data | 1 GiB | Total, all vendors |
| Firestore document reads | 50,000 a day | Per project, so all vendors, staff and customers share it |
| Firestore document writes | 20,000 a day | |
| Firestore document deletes | 20,000 a day | |
| Firestore network egress | 10 GiB a month | |
| Hosting storage / transfer | 10 GB / 360 MB a day | Hosting is not in use yet |
| Authentication | 50K monthly active users | Google sign-in |
| Cloud Storage, Cloud Functions | Not available on Spark | Hence no Storage and no Functions |

- Daily quotas reset around **midnight Pacific time = 13:30 IST (winter) or 12:30 IST (summer)**, not at midnight in India.
- Past a limit, Firestore **refuses requests until the reset**. The app keeps working offline from the cache, but nothing syncs, and screens without cached data show their error state.
- Billing facts that matter here: a query that returns nothing still costs 1 read; `getDoc` of a missing doc costs 1 read; a listener costs 1 read per doc when it starts and 1 per changed doc after that; a listener that restarts within 30 minutes is charged only for changed docs, after 30 minutes for the full result again. An aggregation (`count`, `sum`) costs 1 read per up to 1,000 index entries.

## 2. Estimate for one vendor with 200 customers

Assumptions: 200 customers, about 5 areas and 5 items, 1 helper with half the route, 100 customers who use the app (1 open a day), the owner opens the app about 6 times a day, 1 to 2 ledger entries per customer per month (bill and payment) after Step 2, plan changes about twice a year per customer. Reads after this step's fixes.

| Who and what | Reads a day | Writes a day |
|---|---|---|
| Owner shell (business, areas, items) × 6 opens | ~70 | 0 |
| Owner Today: live listener on the day, 200 docs × ~4 cold starts, plus changes | ~1,000 | 0 |
| Marks (owner and helper, 1 write each) | — | ~200 |
| Tomorrow's sheet, once a day after the cutoff: 200 customers + ~250 plan versions + changes + running pauses + existing docs | ~500–700 | ~200 creates |
| Daily summary (30 s after marks settle, skipped when unchanged) | 0 | ~10–20 |
| Customers / Billing tabs: 50 customers (dues are on the customer doc) + their plan docs, cached 2 min, ~3 real loads | ~200–400 | 0 |
| "Dues pending" / "Due 2+ months" filters: owing customers (≤ 200) + their plans, cached 2 min | ~50–300 when used | 0 |
| Customer detail: customer + plan versions + that customer's ledger (~2 entries a month) | ~30 each, ~5 a day = ~150 | 0–1 (cache repair only on mismatch) |
| Payments recorded (ledger entry + customer dues cache, one batch) | 0 | ~2 each, ~10 a day = ~20 |
| Payment claims (Phase 2 Step 3): customer "I have paid" (1 create); owner Billing tab listener on pending claims only (≤ 20 docs, live only while Billing is open); confirm screen (claim + customer, 2 reads) and one batch (ledger entry + claim + customer cache = 3 writes); dashboard `count` of pending claims (1 read) | ~30–60 | ~3 per confirmed claim, ~10 a day = ~30 |
| Customer pay and Bills screens: own customer doc (1) + latest 5 claims (≤ 5), live only while open | ~6 each, ~30 a day = ~180 | 0 |
| WhatsApp "Pay now" page (/pay): everything is in the link | 0 | 0 |
| Dashboard: ≤ 31 summaries + `sum` and `count` aggregations over customers' cached dues + top 5 + `sum` of this month's payments, cached 10 min, ~2 loads | ~80 | 0 |
| One bill opened, open month: customer + ≤ 31 deliveries by id + rates (cached); dues from the customer doc | ~33 each, ~10 a day = ~330 | 0 |
| One bill opened, closed month: customer + the stored bill doc | 2 each | 0 |
| Helper route: listener on assigned areas, ~100 docs × 3 cold starts | ~300 | (marks above) |
| Customers' app: profile, items, rates, own plans, changes, pauses and the month's deliveries (~45 per cold open) × 100 | ~4,500 | ~10 (changes, pauses) |
| **Total, normal day** | **~7,200–8,500** | **~470** |
| Month close, once a month: the month's delivery docs (~6,000) + existing bills + billed customers (~200) | **+ ~6,400 once** | + ~600 (bill doc, ledger entry, customer cache per customer) |
| Month-end sending after the close: 200 bills × 2 reads (stored bill) | + ~400 | + ~200 (sent status, Step 4) |

## 3. Estimate for 5 such vendors (one project)

| | Normal day | Month-end day | Limit |
|---|---|---|---|
| Reads | ~36,000–43,000 | ~70,000–75,000 if all 5 close their month on the same day; ~50,000 if closes are spread over two days | 50,000 |
| Writes | ~2,400 | ~5,400 | 20,000 |
| Deletes | ~0 (demo delete is rare, a few hundred) | — | 20,000 |
| Stored data | ~1 KB per delivery doc plus index overhead: 200 × 365 × 5 ≈ 365K docs ≈ 0.5–0.7 GiB a year | | 1 GiB |
| Egress | ~50 MB a day at ~1 KB a read ≈ 1.5 GiB a month | | 10 GiB a month |

**Verdict (after Step 2):** writes and egress are comfortable. **Reads are the limit** but now fit: 5 vendors of 200 customers use ~36K–43K on a normal day. **Month close** costs ~6,400 reads per vendor once a month (one read per delivery doc): if every vendor closes on the same day the project goes over 50K, so closes should spread over the first days of the month (each vendor's own Billing tab offers it; nothing forces the 1st). After the close, bills are read from stored bill docs (2 reads), not 31 deliveries. **Storage** reaches 1 GiB in about 1.5–2 years at 5 vendors: plan an archive (backup to Drive, then delete old delivery docs, within the 20K deletes a day).

## 4. Heaviest screens (in order)

1. **Month close** (once a month per vendor): one read per delivery doc of the month, from the server. Unavoidable without Functions; spread across days.
2. **Customer app home (all customers together):** ~45 reads each cold open; it is the largest total because there are many customers. Listeners stay on what is on screen; the month's deliveries query is bounded by date.
3. **Bill screen for the open month:** ~33 reads a bill (closed months: 2).
4. **Owner Today:** 200 docs per cold start of the listener; fine, since it is the screen's own data.
5. **Tomorrow's sheet build:** every customer and every plan version, once a day per owner device.

## 5. What to watch

- Firebase console > Firestore > Usage: reads a day. Act at about 35,000 (70%).
- Ledger size per vendor: no longer read by lists or the dashboard (dues are cached on customer docs). Only the customer screen and the one-time cache fill read a ledger.
- Month-close day: watch reads on the day owners close (Billing tab). If several vendors close on the 1st, spread them.
- `orderChanges` and `pauses` per customer: the customer app listens to all of a customer's own (they grow slowly, ~50 a year). If it grows, add `date >= today` with an index (customerUid + date).
- Plan versions: every plan change adds a doc that every sheet build reads. If customers change plans often (Step 5), keep the current plan on the customer doc.
- Month-end bill runs (Step 4, bulk send): send from the stored bill docs written by month close (Step 2), never re-read 31 deliveries per customer.
- Several owner devices: each builds tomorrow's sheet once (reads only; the creates are rejected as duplicates).
- Stored data against 1 GiB (console > Firestore > Usage).

## 6. Guardrails (every step)

- **One record per event** (delivery, ledger entry, claim). Never a running total in a shared doc; summaries are rewritten snapshots.
- **Summary docs instead of scans:** daily (`dailySummaries/{date}`) and, from Step 2, a per-customer dues cache on the customer doc (`dues`, `duePaise`, `dueSince`) updated with increments in the same batch as every ledger entry. It is derived, never the truth: the ledger is. Dashboards use aggregations (`sum`, `count`) over it, never raw history.
- **Pagination:** lists load 50 at a time; extra data (dues, plans) only for the loaded page (`customerId in [30 ids]`).
- **Listeners only on visible data:** Today's day, the helper's areas, the customer's own docs. One-off reads (`getDocs`) for everything else.
- **Caching:** `lib/cache.ts` (in memory): first customer page 2 min, rates and member names 10 min, dashboard ledger totals 10 min; writes drop the matching key. `lib/once.ts` (per device): tomorrow's sheet built once a day, same-day reconcile once, identical summaries never rewritten. Firestore's persistent cache keeps offline work.
- **No reads inside loops:** batch with `in` queries or read by known id; if a loop is unavoidable, cap it (for example ≤ 31 day docs for one bill).
- **Bounded queries:** pauses are read with `to >= day` (running ones), not every pause that ever started.
- **No uploads to Storage:** no images; offers use text, colour and icon banners. Backups go to the owner's own Google Drive (Step 7).
- Each step that adds a read pattern adds a line to section 2 and checks the total in section 3.

## 7. Changes made in Phase 2 Step 1

| Where | Before | After |
|---|---|---|
| Customers and Billing lists | Whole-vendor ledger (≤ 2,000) + all plan versions (≤ 2,000) on every open | Ledger and plans for the loaded page only (`in` queries of 30), first page cached 2 min |
| Dashboard ledger totals | ≤ 2,000 reads every open | Cached 10 min, dropped when dues are added (Step 2 replaces it) |
| Tomorrow's sheet | Rebuilt (all customers + plans + deliveries) on every app session after the cutoff | Once a day per device; redone after a customer or plan write on that device |
| Same-day reconcile and Refresh | Re-read the day's deliveries | Reuse the live listener's rows (unless the listener is capped) |
| Pauses in the sheet build | Every pause with `from <= day` (grows forever) | Pauses with `to >= day` |
| Daily summary | Written 4 s after every change, and on every Today open | 30 s after changes settle, skipped when identical to the last write |
| Rates, member names | Read on every Today and bill open | Cached 10 min |

## 8. Changes made in Phase 2 Step 2

| Where | Before | After |
|---|---|---|
| Customers and Billing lists | Ledger entries for the loaded page (`customerId in [30]`) | 0 ledger reads: `duePaise` on each customer doc |
| "Dues pending" filter | Only the loaded pages | Server query `duePaise > 0` (biggest first), plus "Due 2+ months" (`dueSince <= month − 2`), cached 2 min |
| Dashboard collections | Ledger scan ≤ 2,000 docs | `sum(duePaise)`, `count(dueSince <= …)`, top 5 by `duePaise`, `sum(amountPaise)` of this month's payments: ~5 reads |
| Bill screen | Customer + ≤ 31 deliveries + ≤ 500 ledger entries | Customer + ≤ 31 deliveries (open month) or + 1 stored bill doc (closed month); dues from the customer doc |
| Today's detail panel (desktop) | That customer's whole ledger | The customer doc (1 read) |
| Month close (new) | — | Once a month, ~1 read per delivery doc + ~3 writes per billed customer, in batches of 8 (rules lookups limit) |
| Dues cache fill (new, once per business) | — | Reads the whole ledger once, writes each customer with entries, then sets `duesCacheV: 1` |
| Send bills one by one (Step 4) | — | One page of 50 stored bills + their 50 customers (about 100 reads, 200 customers = 400 reads once a month), 1 write per "Mark sent"; opening a bill for the PDF adds no reads |
| Customer Bills tab (Step 4) | — | Customer doc (live) + 1 bill doc read; no ledger or delivery reads |

## 9. Changes made in Phase 2 Step 5

| Screen or action | Reads | Writes |
|---|---|---|
| Day sheet build (once a day) | + 2 queries: the day's holidays (usually 0 docs = 1 read) and one-time orders (1 read when none) | One extra field on rows that have an order |
| Customer app start (per vendor) | + a live `holidays` query for upcoming days only (usually 0 to 5 docs) | 0 |
| Customer order screen (C4) | Own one-time orders (live while open, a few docs) | 1 per plan change or order |
| Not received screen (C5) | 1 (existing complaint for that day) + the month's deliveries (already live elsewhere) | 1 per complaint |
| Dashboard | + 1 `count` aggregation on open complaints | 0 |
| Owner complaints list | One live listener, at most 50 open complaints, only while open | 0 |
| Resolve a complaint | Customer, delivery, rates (cached) = 2-3 reads | 3 (complaint, ledger entry, customer dues cache) in one batch |
| Holidays screen (S3) | Upcoming holidays (≤ 100) once; a sheet re-sync reads customers and plans for today or tomorrow only when the holiday is that near | 1 per day marked |

## 10. Changes made in Phase 2 Step 7 (backup and restore)

| Action | Reads | Writes |
|---|---|---|
| Daily backup built on the previous one (one vendor, 200 customers): business + customers, plans, items, areas, rates, pauses, holidays, offers, members, join requests whole (~500-700); order changes, one-time orders (3 days) and summaries (7 days) (~50); deliveries built, marked or edited in the last ~4 days (~800-1,200); ledger, bills, claims, complaints created or changed in the last ~4 days (~50-300) | **~1,500-2,500 a day** | 1 (business doc `lastBackupAt`) |
| First backup, or no recent backup at hand: every doc once. The app shows the estimate first (count queries, ~20 reads) and never starts an automatic one above 5,000 | = number of docs (a 200-customer vendor: ~6,000 a month of deliveries, so ~75,000 after a year: more than one day's quota; take it after the reset or accept the warning) | 1 |
| Previous backup: from this device's IndexedDB, else downloaded from Drive | 0 | 0 |
| Restore preview: 9 count queries | ~9-90 | 0 |
| Restore: safety backup (as a daily backup), then only docs that differ | as above | ≤ docs in the backup; usually a few hundred. Capped at 15,000 a day (resume the next day) |
| Drive list, upload, prune | 0 (Google Drive API, not Firestore) | 0 |

5 vendors backing up daily add ~7,500-12,500 reads to the ~36K-43K normal day: **~44K-55K, at or over the 50K limit.** Until reads are cut elsewhere, owners of a busy project can switch "Back up when the app opens" off and back up every 2-3 days, or backup reads move to Blaze (LATER 10b). The "Back up on open" banner is the main control: it never reads anything until the owner taps.

