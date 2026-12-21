# DoorDelee RUNBOOK: what to type, in order

Rules for every session:
1. `/clear`
2. `/model opus` or `/model sonnet` (as shown)
3. Paste the message
4. When it finishes: check the app, make sure it committed, and ask it to update docs/PROGRESS.md

Standard opening line used in every message below:
"Read docs/PROGRESS.md (if it exists), CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need."

---

## 0. Prompt 1 (done) and its follow-up answers  [Opus]

```
Answers to PLAN.md section 7:
1. "Add custom field": leave it out of Phase 1. Do not build it and hide that button.
   Add it to the Phase 3 list as "optional extra fields per item (brand, fat %)".
2. Yes. Auto-link a customer by phone only when the phone is verified by OTP.
   Otherwise create a join request for the owner to approve, or use the invite link or 6-digit code.
   Never link by an unverified phone number.
Update docs/PLAN.md with both decisions and commit it.
```

## 1. Prompt 2, Steps 1 and 2: foundation, login, security rules  [Opus]

```
Read PROMPTS.md and execute Prompt 2, Steps 1 and 2 only.
Follow CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.

Scalability rules:
- Never keep running totals in a document that many deliveries update; store one record per delivery
  and use daily summary documents per vendor.
- Paginate long lists and listen only to today's data.
- Backup and bill generation will later run as separate queued jobs per vendor.
- Write emulator tests for the security rules (vendor isolation, staff route-only, customer own records).

Stop after Step 2 with a five-line report. Then update docs/PROGRESS.md and commit.
```

## 2. Prompt 2, Step 3: setup wizard  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 2, Step 3 only (setup wizard, mobile and desktop).
Report in five lines, update docs/PROGRESS.md and commit.
```

## 3. Prompt 2, Step 4: customers  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 2, Step 4 only (customers and add customer).
Report in five lines, update docs/PROGRESS.md and commit.
```

## 4. Prompt 2, Step 5: Today's deliveries and staff view  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 2, Step 5 only (Today's deliveries, staff limited view, offline).
Report in five lines, update docs/PROGRESS.md and commit.
```

## 5. Prompt 2, Step 6: customer app  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 2, Step 6 only (customer app).
Report in five lines, update docs/PROGRESS.md and commit.
```

## 6. Prompt 2, Step 7: dashboard and bill basics  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 2, Step 7 only (dashboard, customers menu bill, WhatsApp message).
Report in five lines, update docs/PROGRESS.md and commit.
```

## 7. Prompt 2, Step 8: wrap-up  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md.
Read PROMPTS.md and execute Prompt 2, Step 8 only (empty, loading, error and offline states, README, PWA check).
Report in five lines, update docs/PROGRESS.md and commit.
```

STOP HERE AND TEST: you now have a working MVP. Try it with one real vendor and a few customers on real phones. Write down what is wrong, and fix it before Phase 2 (use Opus if Sonnet cannot fix something in two tries).

## 8. Prompt 3, Steps 1 and 2: ledger billing and UPI payments  [Opus]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 3, Steps 1 and 2 only (ledger billing and dues, UPI payments with I have paid and owner confirmation).
Write tests for dues allocation (oldest first), partial payments and rate history.
Report in five lines, update docs/PROGRESS.md and commit.
```

## 9. Prompt 3, Steps 3 and 4: bills and PDF, pause, holidays, complaints  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 3, Steps 3 and 4 only.
Report in five lines, update docs/PROGRESS.md and commit.
```

## 10. Prompt 3, Step 5: backup and restore  [Opus]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 3, Step 5 only (backup and restore).
Run backups per vendor as separate queued jobs. Always take a safety backup before a restore, and test restore in the emulator.
Report in five lines, update docs/PROGRESS.md and commit.
```

## 11. Prompt 3, Steps 6 and 7: offers, push notifications, wrap-up  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 3, Steps 6 and 7 only.
Report in five lines, update docs/PROGRESS.md and commit.
```

## 12. Prompt 4: Phase 3  [Sonnet]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md. Read only docs/TOKENS.md and the DESIGN_INDEX rows you need.
Read PROMPTS.md and execute Prompt 4, but only the first two bullets (staff and routes polish, multiple vendors per customer). Stop and report.
```

Run the remaining Prompt 4 bullets one or two at a time the same way (one-time orders and profit, CSV import and export, Hindi and Marathi).

## 13. Final pass: accessibility, performance, deployment  [Opus]

```
Read docs/PROGRESS.md, CLAUDE.md and docs/PLAN.md.
Do the final pass from Prompt 4: accessibility (contrast, keyboard, focus), performance on a mid-range
Android over 4G, security rules review, cost and scalability review, and a deployment guide for Firebase Hosting.
Report in five lines, update docs/PROGRESS.md and commit.
```

---

If anything breaks: `/model opus`, then "Read docs/PROGRESS.md. Here is the problem: <describe>. Find the cause before changing code, fix it, add a test, and commit."
