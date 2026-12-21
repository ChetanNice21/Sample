# Rules and indexes to paste (running list)

Every change to `firestore.rules` or `firestore.indexes.json` in Phase 2, newest last. The user publishes by pasting
`firestore.rules` into the Firebase console (Firestore > Rules) and creating indexes by hand (Firestore > Indexes).
`firestore.rules` and `firestore.indexes.json` in git are the source of truth: always paste the whole current file.

Still unpasted from Phase 1 (see PROGRESS.md): rules changes from Prompt 2 Steps 3, 5, 5 review and 6.

| Phase 2 step | Rules change | Index change | Why |
|---|---|---|---|
| 1 Free-plan budget | None | None | New queries use only single-field indexes (`customerId in [...]` on ledger and plans, `to >=` on pauses), which Firestore creates automatically |
| 2 Ledger billing and dues | **Changed. Paste the whole `firestore.rules` again.** (1) `ledger` create now checks every entry: `amountPaise` a non-zero int, `period` is "before" or YYYY-MM, payments negative, bills and opening dues positive, note ≤ 300 chars; a `bill` entry must have id `bill_{customerId}_{period}` and its bill doc must exist after the batch. (2) `bills` create is now allowed for the owner (was function-only): id `{customerId}_{month}`, `ledgerEntryId` = `bill_` + id, `charges` > 0 and equal to that ledger entry's amount (getAfter). (3) `rates` create: `amount` ≥ 0, `effectiveFrom` a string, optional `weekdays` (list of 1-7) and `cleared` (bool) for day-specific rates. Customer docs carry the new dues cache (`dues`, `duePaise`, `dueSince`); no rule change was needed for that (owner-managed as before). | None. New queries use single-field indexes (`customers.duePaise`, `customers.dueSince`, `bills.month`, `deliveries.date` range) and one two-equality query (`ledger` type == payment and period == month), which Firestore serves by merging single-field indexes | Month close without Cloud Functions writes bills from the owner's device; the rules pair each bill with exactly one ledger entry so a month can be billed only once per customer. Day-specific rates (Sunday newspaper) |
