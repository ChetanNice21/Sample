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
| Customers / Billing tabs: 50 customers + their ledger and plan docs, cached 2 min, ~3 real loads | ~300–600 (grows with ledger history until Step 2) | 0 |
| Dashboard: ≤ 31 summaries + ledger scan capped at 2,000, cached 10 min, ~2 loads | ~500–4,000 (**heaviest; grows with ledger size until Step 2**) | 0 |
| One bill opened: customer + ≤ 31 deliveries by id + ledger + rates (cached) | ~45 each, ~10 a day = ~450 | 0 |
| Helper route: listener on assigned areas, ~100 docs × 3 cold starts | ~300 | (marks above) |
| Customers' app: profile, items, rates, own plans, changes, pauses and the month's deliveries (~45 per cold open) × 100 | ~4,500 | ~10 (changes, pauses) |
| **Total, normal day** | **~7,500–11,500** | **~450** |
| Month-end, if all 200 bills are opened one by one (Step 4 bulk send) | **+ ~9,000** | + ~400 (bills, sent status) |

## 3. Estimate for 5 such vendors (one project)

| | Normal day | Month-end day | Limit |
|---|---|---|---|
| Reads | ~38,000–57,000 | ~83,000–102,000 if every bill is opened that day | 50,000 |
| Writes | ~2,300 | ~4,300 | 20,000 |
| Deletes | ~0 (demo delete is rare, a few hundred) | — | 20,000 |
| Stored data | ~1 KB per delivery doc plus index overhead: 200 × 365 × 5 ≈ 365K docs ≈ 0.5–0.7 GiB a year | | 1 GiB |
| Egress | ~50 MB a day at ~1 KB a read ≈ 1.5 GiB a month | | 10 GiB a month |

**Verdict:** writes and egress are comfortable. **Reads are the limit:** 5 vendors of 200 customers sit at or just over 50K on a normal day until Step 2 replaces the dashboard ledger scan and the per-page ledger reads with stored dues totals (saves ~1,000–4,000 a vendor). Month-end bill sending at 31+ reads a bill would blow the quota: Step 4 must spread it or read stored bill docs (see section 5). **Storage** reaches 1 GiB in about 1.5–2 years at 5 vendors: plan an archive (backup to Drive, then delete old delivery docs, within the 20K deletes a day).

## 4. Heaviest screens (in order)

1. **Dashboard:** ledger scan up to 2,000 docs. Now cached 10 minutes; Step 2 must switch to stored per-customer dues and a monthly collections summary.
2. **Customer app home (all customers together):** ~45 reads each cold open; it is the largest total because there are many customers. Listeners stay on what is on screen; the month's deliveries query is bounded by date.
3. **Bill screen at month-end:** ~45 reads a bill × 200.
4. **Owner Today:** 200 docs per cold start of the listener; fine, since it is the screen's own data.
5. **Tomorrow's sheet build:** every customer and every plan version, once a day per owner device.

## 5. What to watch

- Firebase console > Firestore > Usage: reads a day. Act at about 35,000 (70%).
- Ledger size per vendor: the per-page dues reads and the dashboard scan grow with it until Step 2.
- `orderChanges` and `pauses` per customer: the customer app listens to all of a customer's own (they grow slowly, ~50 a year). If it grows, add `date >= today` with an index (customerUid + date).
- Plan versions: every plan change adds a doc that every sheet build reads. If customers change plans often (Step 5), keep the current plan on the customer doc.
- Month-end bill runs (Step 4): store each month's bill once as a `bill` ledger entry plus a bill doc, and send from that, instead of re-reading 31 deliveries per customer each time.
- Several owner devices: each builds tomorrow's sheet once (reads only; the creates are rejected as duplicates).
- Stored data against 1 GiB (console > Firestore > Usage).

## 6. Guardrails (every step)

- **One record per event** (delivery, ledger entry, claim). Never a running total in a shared doc; summaries are rewritten snapshots.
- **Summary docs instead of scans:** daily (`dailySummaries/{date}`) and, from Step 2, per-customer dues totals and monthly summaries. Dashboards read summaries, never raw history.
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
