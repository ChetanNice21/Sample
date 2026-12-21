# Rules and indexes to paste (running list)

Every change to `firestore.rules` or `firestore.indexes.json` in Phase 2, newest last. The user publishes by pasting
`firestore.rules` into the Firebase console (Firestore > Rules) and creating indexes by hand (Firestore > Indexes).
`firestore.rules` and `firestore.indexes.json` in git are the source of truth: always paste the whole current file.

Still unpasted from Phase 1 (see PROGRESS.md): rules changes from Prompt 2 Steps 3, 5, 5 review and 6.

| Phase 2 step | Rules change | Index change | Why |
|---|---|---|---|
| 1 Free-plan budget | None | None | New queries use only single-field indexes (`customerId in [...]` on ledger and plans, `to >=` on pauses), which Firestore creates automatically |
