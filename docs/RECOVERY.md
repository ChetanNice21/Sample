# DoorDelee: recovery guide (rebuild from scratch)

Use this if the laptop, the GitHub account or the Firebase project is lost. Read it now, not on the bad day.

## 1. What to keep, and where

| Keep | Where to store it | Notes |
|---|---|---|
| **The repo** (code, `docs/`, `design/`, `firestore.rules`, `firestore.indexes.json`) | GitHub (private) plus a second copy: a `git clone --mirror` on an external drive, or a second remote | Keep a copy outside GitHub in case the account is locked. |
| **`.env` values** (the six `VITE_FIREBASE_*` for dev and for production) | A password manager entry per project ("DoorDelee dev env", "DoorDelee prod env"), and GitHub Actions secrets | They are not secret by nature but must match the right project. Never commit `.env`. |
| **Firebase project ids** (dev `doordelee`, production id) and which Google account owns them | Password manager note | Add a second owner (another Google account you control) in Firebase > Project settings > Users and permissions so one lost account is not fatal. |
| **Service account key** (deploy) | Only as the GitHub secret `FIREBASE_SERVICE_ACCOUNT_PROD`. Not in the repo, not on disk. | If lost, just create a new one (docs/DEPLOY.md B). It cannot be read back from GitHub; that is by design. Rotate every 90 days. |
| **Drive backups** | Each owner's own Google Drive, folder "DoorDelee backups" | The real customer data lives in Firestore; these are the only copy outside it. Tell owners to keep Google Drive storage free and not to delete the folder. Occasionally download a copy of an important vendor's latest backup. |
| **The rules** | `firestore.rules` in git, full copy also at the end of `docs/RULES_TO_PASTE.md` | Console rules history is a bonus, not the source. |
| **Domain and DNS** | Registrar login in the password manager; a note of the DNS records (A/TXT values from Firebase Hosting > Custom domain) | Renew the domain with auto-renew and a second contact email. |
| **Brand assets** | `app/src/assets/brand`, `app/src/config/brand.ts`, `design/` (in git); original logo files (SVG) also in the password manager's files or a cloud folder | The logo will change later; keep the editable source. |
| **Google Cloud / OAuth settings** | A note: consent screen app name, support email, scopes (`drive.file`), authorized domains, publishing status | Needed to recreate sign-in and backups exactly (docs/DEPLOY.md D). |
| **GitHub secrets list** | The table in docs/DEPLOY.md B | Values come from the password manager. |

Never keep: service account JSON files on a laptop, keys in chat or email, real customer data in the repo.

## 2. Rebuild from scratch

Do these in order. Time: about one to two hours plus index build time.

1. **Code:** get the repo (GitHub, or your mirror): `git clone <repo> doordelee && cd doordelee`. Install Node 26
   (`nvm install`, version in `.nvmrc`), then `npm ci`.
2. **New Firebase project** if the old one is gone: follow docs/DEPLOY.md section A (Spark, Firestore `asia-south1`,
   Google sign-in only, web app, Hosting). If the old project still exists, skip to step 3.
   Project ids can never be reused after deletion; a new id means new config values everywhere.
3. **Config:** copy `.env.example` to `.env`, fill the six values from the password manager (or the new web app).
   Check locally with `npm run dev`. Update the GitHub secrets (`PROD_PROJECT_ID`, `VITE_FIREBASE_*`).
4. **Rules and indexes:** paste in the order of docs/DEPLOY.md section C (indexes, then rules). Wait for the indexes to say Enabled.
5. **Google Cloud:** enable the Drive API, set the consent screen, `drive.file` scope, authorized domains, publish the app
   (docs/DEPLOY.md D). Add the domain to Firebase Authentication > Authorized domains.
6. **Deploy:** create a new service account key (Firebase Hosting Admin only), store it as the GitHub secret, run the
   **Deploy to production** workflow (docs/DEPLOY.md B). Reconnect the custom domain (Hosting > Add custom domain, update DNS).
7. **Restore the data** (only if Firestore data was lost; if the project is intact skip this):
   a new project has no users, so vendors must sign in again with the same Google account (the app's user ids will differ
   in a new project). Each owner signs in, creates a business (any name), then Settings > Backup > Restore from Drive,
   chooses the newest backup, checks the preview and types RESTORE. The restore rebuilds customers, deliveries and the
   ledger and recomputes dues. Customers and helpers then re-join with the vendor's new code or invite link and the owner
   approves them (their old links to the vendor are not in the backup because accounts are per project).
   Test this on a throwaway business first (the release checklist does).
8. **Verify:** run the smoke test in docs/DEPLOY.md E (owner, customer, helper), check Usage, and note the date and the
   commit hash in docs/PROGRESS.md.
9. **Tell users** what happened, what was restored (up to the backup date) and what they need to re-do (deliveries marked since the last backup).

## 3. Smaller failures

| Problem | Fix |
|---|---|
| Lost the dev `.env` | Firebase console > Project settings > Your apps > Web app > Config. |
| GitHub account lost | Push the mirror to a new repo, recreate the secrets and the `production` environment. |
| Deploy key leaked or lost | Delete in IAM, create a new key, update the secret. |
| Owner lost their Google account | They cannot sign in; if they have a downloaded backup file, a new account can restore it from file (Settings > Backup > Restore from a file). |
| Bad release | docs/DEPLOY.md F (rollback). |
| Drive backups failing weekly | The consent screen is still in Testing: publish it (docs/DEPLOY.md D). |
