# DoorDelee: what is pending after the build

Status: Phases 1, 2 and 3, email + password sign-in (E1) and colour themes (E2) are built and committed. Nothing has been tested with real accounts, the rules tests have never run,
and nothing is deployed. Everything below is checking, fixing and launching.

Last updated: 2026-12-22

## A. Things only YOU can do (checklist)

### A1. Firebase console (dev project)
- [ ] Authentication > Get started > Sign-in method > enable Google (with a support email)
- [ ] Authentication > Sign-in method > enable Email/Password
- [ ] Authentication > Settings > User actions > turn on Email enumeration protection
- [ ] Firestore Database created in production mode, location asia-south1
- [ ] firestore.rules CHANGED in E1: re-paste the whole block at the end of docs/RULES_TO_PASTE.md (Firestore > Rules) and Publish, even if you pasted before. Indexes did not change. storage.rules changed too, but only matters if Storage is turned on
- [ ] Create the indexes in the order in docs/RULES_TO_PASTE.md
- [ ] Authentication > Settings > Authorized domains contains localhost

### A2. Google Cloud (same project)
- [ ] Turn on the Google Drive API
- [ ] OAuth consent screen: add your Gmail as a test user (Testing mode lets only listed users sign in, tokens expire after 7 days)
- [ ] Add the drive.file scope to the sign-in

### A3. GitHub
- [ ] git push (Phase 3, E1 and E2 are only local; remote main is more than 30 commits behind)
- [ ] Open the Actions tab and read the rules-tests result. The tests now include 7 new Firestore tests for verified and unverified email users (plus 1 for Storage). ALL rules tests, old and new, are unrun until GitHub Actions runs them
- [ ] If any rules test fails, use Opus to fix (see Prompt B2)

### A4. Test round with real people (owner, helper, customer; real phones if possible)
- [ ] Owner: sign in, wizard, add customers, mark deliveries online and offline
- [ ] Helper: join with a staff link, sees only own route, Delivered and Not delivered only
- [ ] Customer: join with a code, skip, change and pause tomorrow, see calendar and bills, pay with UPI and "I have paid"
- [ ] Owner: confirm payment, bill with previous dues, WhatsApp message, PDF through print, bulk send
- [ ] Offers: create one starting now, customer sees it (this query was never proven)
- [ ] Month close, backup to Drive, restore from Drive on a THROWAWAY business
- [ ] Hindi and Marathi switch, dark mode on every main screen
- [ ] Email sign-in (needs A1 first):
  - [ ] Sign up with a new email: the "Check your email" screen shows, the email arrives (check spam), the link verifies, "I have verified" opens the app
  - [ ] Unverified user: sees only the "Check your email" screen and no data, also after a reload
  - [ ] Wrong password and unknown email: the same message for both
  - [ ] Forgot password: same confirmation for any email, the reset email arrives, the new password works
  - [ ] Same email with Google and password (link flow): sign up with a password and verify, sign out, try Google. If the app asks for the password, enter it; after that both methods open the same account and data
  - [ ] Sign out works after email sign-in and after Google; the next user on that device sees none of the old data
- [ ] Themes (Appearance screen, from owner Settings, customer Profile and the helper header):
  - [ ] Pick each of the 7 themes (Indigo, Ocean, Violet, Rose, Amber, Slate, Green) and check main screens in light and in dark
  - [ ] The choice survives a reload, with no flash of the old colours
  - [ ] Second device: sign in with the same account, the theme and light/dark choice follow (an already open device picks it up when the app is reopened)
  - [ ] PWA theme colour: on an installed app the browser or status bar follows the theme. The icon and splash screen stay Indigo (expected)
- [ ] Offline on a real phone: airplane mode, mark deliveries, reconnect, nothing lost
- [ ] Write every problem in docs/BUGS.md (template in Prompt B1)

### A5. Decisions for you
- [x] Field border contrast (LATER item 43): done by E2 (f04e2ff). Inputs and outline buttons are at least 3:1 in every theme, card borders stay subtle
- [ ] Which free-plan trade-offs are acceptable (see docs/PAID_FEATURES.md): no push, no automatic backup while the app is closed, manual month close
- [ ] Do you need phone OTP before launch (customers without Gmail)? See docs/PAID_FEATURES.md
- [ ] Join-code guessing limit (REQUIRED before public launch, docs/PAID_FEATURES.md): either (a) accept that the owner approves every join request, so a guessed code only sends a request (free, nothing to build), or (b) switch to longer codes with an expiry (run Prompt B1b on Sonnet)
- [ ] Five or more vendors will hit the 50K read limit: decide between backups every second day and a paid plan before the fifth vendor

### A6. People
- [ ] A Hindi and Marathi speaker reviews docs/TRANSLATION_REVIEW.md (start with the 672 money, bill, backup and delete rows)
- [ ] The same speaker reviews the new sign-in (E1) and Appearance (E2) texts. They are NOT in the table yet: first run `node app/scripts/gen-translation-review.mjs`
- [ ] Choose the first real vendor and 5 to 10 customers for a pilot

### A7. Launch (only after A3 and A4 are clean)
- [ ] Follow docs/DEPLOY.md: separate production Firebase project, deploy key and GitHub secrets, deploy Hosting through GitHub Actions or Cloud Shell
- [ ] In the PRODUCTION project enable Email/Password and Email enumeration protection too (docs/DEPLOY.md step 3 still says Google only; LATER item 47)
- [ ] Paste the final rules and indexes into the PRODUCTION project too
- [ ] Production Google sign-in consent screen set up (check Google's current rules for publishing it)
- [ ] Back up the whole project folder and keep secrets in a password manager (docs/RECOVERY.md)
- [ ] Invite the pilot vendor and watch Firebase usage for a week

## Launch blockers (current)
1. Rules tests have never run: push (more than 30 commits are local only) and get them green in Actions.
2. Nothing tried with real accounts (A4); Auth, Firestore, Drive API not set up (A1, A2); rules (changed again in E1) and indexes not pasted.
3. Join-code guessing limit decision (A5). 4. Translations unreviewed (A6) if you market in Hindi or Marathi.
5. Not verified: email sign-in (sign-up, verify, reset, Google link), themes on signed-in screens, signed-in Today speed on a real phone, offers query, offline on a phone, month close and restore on a real account.
6. docs/TEST_PLAN.md and docs/BUGS.md do not exist yet (Prompt B1 creates them).

## B. Prompts to run later in Claude Code

How to run: open Claude Code in this folder, /clear, set the model shown, paste the prompt.

### Done

- [x] **E1 Email + password sign-in:** 39ea6d6 (screens), f7940ea (rules and tests), 82e5446 (functions), d4e5752 (Google link), 306d0b1 (docs)
- [x] **E2 Colour themes and field borders:** f04e2ff (code), 12305f3 (docs)

### B1. Prepare for testing and fix known items  [Sonnet]

```
Read docs/PROGRESS.md, docs/LATER.md, docs/PHASE1_GAPS.md, docs/PAID_FEATURES.md, CLAUDE.md and PENDING.md.
Do these, one at a time, running lint, type checks, tests and the build after each, and commit each:
1. Create docs/TEST_PLAN.md from section A4 of PENDING.md, with expected results for each check.
2. Create docs/BUGS.md as a table template: id, screen, role (owner/helper/customer), steps, expected, actual, error text, severity, status, model needed (Opus for data/rules/money, Sonnet for layout).
3. Make every sign-in and data error show a short specific message and log the real error code to the console (never keys or personal data).
4. Check .github/workflows (rules tests and deploy): confirm they are correct, never print secrets, and that docs/DEPLOY.md matches them. Do not run a deploy.
5. Report in five lines, update docs/PROGRESS.md. Do not add features.
```

### B1b. Longer join codes  [Sonnet] (only if you chose option (b) in A5)

```
Read docs/PROGRESS.md, docs/PAID_FEATURES.md (row "Limit on guessing 6-digit join codes"), docs/RULES_TO_PASTE.md, CLAUDE.md and PENDING.md.
Replace the 6-digit customer join code with a longer code (at least 10 characters from an unambiguous alphabet, no 0/O/1/I) plus an expiry the owner can renew.
Keep the owner approval of every join request. Update the code that creates and checks codes, the Welcome/join screens and the owner's share text, the firestore.rules checks
and the rules tests (add negative tests: wrong length, expired code, another vendor's code). Keep existing codes working until they expire or are replaced.
Tell me clearly if firestore.rules or the index list changed (and update docs/RULES_TO_PASTE.md). Keep Firestore reads and writes low. Run lint, type checks, tests and the build,
update docs/PROGRESS.md and docs/PAID_FEATURES.md (status of that row), and commit. Report in five lines. Do not add other features.
```

### B2. Fix rules test failures from GitHub Actions  [Opus]

```
Read docs/PROGRESS.md, docs/PAID_FEATURES.md, CLAUDE.md and docs/PLAN.md.
The rules tests failed in GitHub Actions. Here are the failing test names and messages (pasted below, no keys).
Find the cause before changing anything. Decide for each failure whether the RULE is wrong or the TEST is wrong, and explain why.
Never loosen a rule just to make a test pass. Fix, add a test for anything that was missing, run lint, type checks and the build,
tell me clearly if firestore.rules or the index list changed (and update docs/RULES_TO_PASTE.md), update docs/PROGRESS.md and commit.

<paste failures here>
```

### B3. Fix a batch of bugs from the test round  [Opus for data, rules, money, offline. Sonnet for layout]

```
Read docs/PROGRESS.md, docs/BUGS.md, CLAUDE.md and docs/PLAN.md.
Fix the open bugs in docs/BUGS.md in order of severity. For each: find the cause first, fix it, add a test where possible, check against the design PNG
for layout bugs (390 and 1440 px, light and dark), and mark it fixed with the commit. Tell me clearly if firestore.rules or the index list changed
(and update docs/RULES_TO_PASTE.md). Keep Firestore reads and writes low (docs/FREE_PLAN_BUDGET.md). Commit after each bug. Report in five lines.
```

### B4. Fix Hindi and Marathi after the speaker's review  [Sonnet]

```
Read docs/TRANSLATION_REVIEW.md and CLAUDE.md. I have a reviewed list of corrections (pasted below). Apply them to the translation files,
keep placeholders and plural forms intact, check long text still fits on mobile (390 px), run lint, type checks, tests and the build, update docs/PROGRESS.md and commit.

<paste corrections here>
```

### B5. Release candidate check  [Opus]

```
Read docs/PROGRESS.md, docs/DEPLOY.md, docs/RECOVERY.md, docs/PAID_FEATURES.md, docs/FREE_PLAN_BUDGET.md and CLAUDE.md.
Act as a release reviewer. Check: no secrets in git history or files; .env ignored; rules and indexes match docs/RULES_TO_PASTE.md; the production build is under the
size and Lighthouse targets; DEPLOY.md can be followed step by step with no local Firebase CLI and no paid plan; every REQUIRED row in docs/PAID_FEATURES.md has a decision.
Fix small problems, list anything that must be decided by me, update docs/PROGRESS.md and commit. Do not deploy.
```

### B6. After the pilot, optional upgrades  [decide with me first]

Use docs/PAID_FEATURES.md. The usual first upgrades, if the pilot shows a need, are push notifications, an automatic nightly backup, phone OTP,
and offer images. Each needs the Blaze plan or a paid service. Ask me before starting any of them.

## C. Order to follow

1. A1 and A2 (console), then A3 (push and Actions).
2. B1 in Claude Code.
3. A4 test round, writing bugs into docs/BUGS.md.
4. B2 and B3 until the bug list is empty.
5. A6 translation review, then B4.
6. B5, then A7 launch with the pilot vendor.
