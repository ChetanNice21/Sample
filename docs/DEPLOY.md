# DoorDelee: deploy to production (free, no local CLI)

Everything here uses the free Firebase **Spark** plan. Nothing in this guide needs a credit card, Cloud Functions,
Cloud Storage or the Firebase CLI on your computer. Hosting is allowed on Spark (about 10 GB stored and 360 MB a day
transfer; see `docs/FREE_PLAN_BUDGET.md`). Read the whole file once before you start.

Golden rules: never reuse the dev project (`doordelee`) for real users; never commit a key or `.env`; paste rules by hand.

## A. Create the production Firebase project

1. Open https://console.firebase.google.com > **Add project**. Name it for example `doordelee-prod`. Turn Google
   Analytics **off**. Keep the **Spark** plan (do not upgrade). Write the project id down (shown under Project settings).
2. **Firestore:** Build > Firestore Database > Create database > location **asia-south1 (Mumbai)** (cannot be changed
   later) > **Production mode** > Create. Leave the rules as they are for now (step C replaces them).
3. **Authentication:** Build > Authentication > Get started > Sign-in method > enable **Google** only. Set the public-facing
   name and a support email. Do **not** enable Phone or any other provider. Settings > Authorized domains: see section D.
4. **Web app config:** Project settings (gear) > Your apps > **Add app > Web** (name `DoorDelee`). Do not tick Hosting
   here. Copy the six config values: apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId. These are not
   secrets, but keep them out of git. Storage stays unused (new buckets need Blaze); the `storageBucket` value is still copied.
5. **Hosting:** Build > Hosting > Get started > click through (nothing to install). Your site is `https://<project-id>.web.app`.
6. **Never reuse dev data.** Do not copy documents, users or backups from the dev project. Sign in to production only
   with real accounts. The sample-data demo vendor is for trying the app, not for production.

## B. Deploy Hosting without a local CLI

The app is a static site, so only Hosting is deployed. `firebase.json` already has the SPA rewrite (`** -> /index.html`)
and cache headers (`no-cache` for `sw.js`, `index.html` and the manifest; one year `immutable` for `/assets/**`).

### Option 1 (recommended): GitHub Actions

The ready file is `.github/workflows/deploy.yml`. It runs only when you start it by hand and type `DEPLOY`. It runs
lint, typecheck and tests, builds with the production config, and deploys **Hosting only**.

1. **Put the repo on GitHub** (private is fine; Actions has a free allowance for private repos too).
2. **Create the deploy key (least privilege).** In https://console.cloud.google.com choose the production project, then
   IAM and Admin > Service accounts > **Create service account** (name `doordelee-deploy`). Grant **only** the role
   **Firebase Hosting Admin** (nothing else; not Owner, not Editor). Done. Open the account > Keys > Add key > Create new key > **JSON**:
   a file downloads. This file is a password.
   - If the deploy later says "permission denied" or "serviceusage.services.use", add the role **Service Usage Consumer**
     to the same account (still least privilege). Do not fall back to Editor or Owner.
   - If your Google account has an organisation policy blocking key creation, ask the admin or use Option 2.
3. **Store it as a GitHub secret.** GitHub repo > Settings > Secrets and variables > Actions > **New repository secret**.
   Add these (names exactly):

   | Secret | Value |
   |---|---|
   | `FIREBASE_SERVICE_ACCOUNT_PROD` | the entire contents of the JSON key file |
   | `PROD_PROJECT_ID` | production project id |
   | `VITE_FIREBASE_API_KEY` | web config apiKey |
   | `VITE_FIREBASE_AUTH_DOMAIN` | web config authDomain |
   | `VITE_FIREBASE_PROJECT_ID` | web config projectId |
   | `VITE_FIREBASE_STORAGE_BUCKET` | web config storageBucket |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | web config messagingSenderId |
   | `VITE_FIREBASE_APP_ID` | web config appId |

   The workflow also uses a GitHub Environment called `production`; create it under Settings > Environments and, if you
   like, add yourself as a **required reviewer** so a deploy needs a second click.
4. **Delete the downloaded JSON file** from your computer (and the Downloads and Trash folders) once the secret is saved.
   Never commit it, paste it in a chat, or attach it to an issue. `.gitignore` should keep `*.json` keys and `.env*`
   out; check with `git status` before every commit.
5. **Run it:** GitHub > Actions > **Deploy to production** > Run workflow > type `DEPLOY`. On success the new release
   is live at `https://<project-id>.web.app`.
6. **Rotate the key** (delete the old key, create a new one, update the secret) every 90 days, and at once if it might
   have leaked (IAM > Service accounts > the account > Keys > delete).

### Option 2: Google Cloud Shell (no install, in the browser)

1. Open https://shell.cloud.google.com signed in as the project owner. It is free and has Node and Git.
2. Clone the repo (use a read-only deploy token or a public fork; never paste a personal password):
   `git clone <repo-url> doordelee && cd doordelee && npm ci`
3. Create `.env` in the repo root with the six production values (`nano .env`; keep `VITE_ENABLE_FUNCTIONS=false`,
   `VITE_ENABLE_PHONE_AUTH=false`). Cloud Shell is private to you, but delete the file when done.
4. `npm run build -w app`
5. `npx firebase login --no-localhost` (or use `--project` with the shell's own credentials) then
   `npx firebase deploy --only hosting --project <production-project-id>`
6. `rm .env` and close the shell.

## C. Paste rules and indexes (every release that changes them)

Rules and indexes are **not** deployed by CI (it needs more permissions and a CLI login; pasting is free and safe).
`docs/RULES_TO_PASTE.md` is the one clean list. In order:

1. **Rules first, before anyone signs in:** Firestore Database > Rules > select all > paste the whole `firestore.rules`
   (the full copy is at the end of `docs/RULES_TO_PASTE.md`) > **Publish**.
2. **Composite indexes:** Firestore Database > Indexes > Composite > Create index. Create the ones marked **Yes**
   (#1 `deliveries` collection group `customerUid` asc + `date` desc; #2 `paymentClaims` `customerUid` asc + `createdAt` desc);
   #3 and #4 are optional. Indexes take a few minutes to build; wait for "Enabled".
3. **Single-field exemption:** Indexes > Single field > Add exemption: `members` field `uid`, collection group scope,
   Ascending enabled (#5, required: it is how a user finds their businesses on sign-in). #6 (`customers.phone`) only if phone OTP is ever turned on.
4. Re-read the table in `docs/RULES_TO_PASTE.md` after each phase: if a new row appeared, create it before the new
   release goes live. **Order for a release that changes rules: indexes first, then rules, then Hosting.**
5. The Firebase **Rules Playground** (Rules tab) can be used to spot-check one read and one write.

## D. Google sign-in, Drive API and the OAuth consent screen (production)

Use https://console.cloud.google.com with the **production** project selected (same project id as Firebase).

**Authorized domains for sign-in:** Firebase console > Authentication > Settings > **Authorized domains** > add your real
domain (for example `doordelee.in` and `www.doordelee.in`). `<project-id>.web.app` and `.firebaseapp.com` are there already.
A custom domain is set in Hosting > Add custom domain (free; follow the DNS records shown, SSL is automatic).
Without the domain here, Google sign-in fails with "unauthorized domain".

**Drive API for backups (drive.file only):**
1. APIs and services > Library > **Google Drive API** > **Enable**. (Without it, backups say "Google Drive is not turned on for this app yet".)
2. Google Auth Platform (older name: OAuth consent screen) > **Branding**: app name `DoorDelee`, **User support email**,
   app logo (optional), app home page, and under **Authorized domains** your domain (and `firebaseapp.com`). Developer contact email.
3. **Data access** > Add or remove scopes > add `https://www.googleapis.com/auth/drive.file` > Save. It is a
   **non-sensitive** scope: no Google verification or security review. Add no other Drive scope. The app asks for it only
   when an owner backs up, never at sign-in, and never from customers or helpers.
4. **Audience** > User type **External**. Publishing status:
   - **Testing:** only listed test users (max 100) can grant Drive access, and **their grant expires after 7 days**, so
     backups would start failing weekly. Fine for you and a few testers only.
   - **In production** (press **Publish app**): any Google user can use it; tokens do not expire after 7 days. With only
     non-sensitive scopes publishing needs no verification. **Do this before real vendors.** Until the brand is
     verified Google may show the domain rather than the name on the consent popup.
5. Each owner's backups appear in their own Drive folder "DoorDelee backups"; the app sees only files it created there.

## E. Release checklist

Before every production release, tick all of these.

1. **Rules tests green in CI first:** GitHub > Actions > Security rules tests > latest run on the commit you will ship is green.
   (They also have to run green once before the very first launch: see the blocker at the top of `docs/PROGRESS.md`.)
2. `npm run lint`, `npm run typecheck`, `npm test` pass (the deploy workflow also runs them).
3. **Paste order** (section C) done: indexes enabled, rules published, then Hosting deployed.
4. **Smoke test on the live site with real accounts**, one owner, one customer, one helper (use three Google accounts):
   - Owner signs in, creates the business, adds an item, an area and two customers, opens Today.
   - Owner marks a delivery (try once with the network off, then back on; it must sync), marks one not delivered, undoes one.
   - Customer joins with the code or invite link, owner approves, customer sees today's delivery, plan, bills and can tap "I have paid"; owner confirms.
   - Helper is invited as staff, sees only the assigned area, marks a delivery, cannot see money or other areas.
   - Owner closes a month, opens a bill, shares it on WhatsApp and prints the PDF.
   - Check that a second owner (another Google account) cannot see the first vendor's data.
5. **Real phone, Today performance:** on a mid-range Android over mobile data, open Today after a cold start; it should be
   usable in about 2 seconds with 50+ customers, and marking a row should feel instant (LATER 21e).
6. **Translations reviewed:** a native Hindi and Marathi speaker has gone through `docs/TRANSLATION_REVIEW.md` (money,
   bill, backup and delete wording first), or the release is English only and you accept the AI text.
7. **Backups tested and a restore tested on a throwaway business:** make a Drive backup, create a new throwaway business,
   restore the backup into it (type RESTORE), check customers, balances and dues match, then delete the throwaway business.
8. Firebase console > Usage: confirm Spark limits are not near (50K reads and 20K writes a day per project; `docs/FREE_PLAN_BUDGET.md`).
9. Note the release: date, commit hash, what changed (add a line to `docs/PROGRESS.md`).

## F. Rollback plan

- **Bad web release:** Firebase console > Hosting > **Release history** > the previous release > three-dot menu >
  **Rollback** (instant, free). Users get the old files at their next visit; the service worker updates on the next load.
  Then fix forward in git and redeploy.
- **Bad rules:** Firestore Database > Rules > **history** (the clock icon / "Rules history"): pick the previous version >
  **Rollback** and publish. Or paste the last known good `firestore.rules` from git (`git show <old-commit>:firestore.rules`). Re-check with the Rules Playground.
- **Bad index:** delete it under Indexes (rebuilding takes minutes); a missing required index shows as an error in the app console with a create link.
- **Bad data (a wrong restore or a bug that wrote data):** every owner has dated backups in their Drive folder "DoorDelee
  backups". In the app: Settings > Backup > Restore from Drive, pick the backup before the problem, read the preview, type
  RESTORE. A safety backup of the current data is made first. If a whole business is damaged, restore into a **new**
  business first to check, then decide. Money is a ledger, so corrections are new entries, not edits.
- **Leaked deploy key:** delete the key in IAM > Service accounts > Keys immediately, create a new one, update the GitHub secret.
- Tell the affected owners what happened and what you restored.

See also: `docs/RECOVERY.md` (rebuilding everything from scratch), `docs/PROGRESS.md`, `docs/LATER.md`.
