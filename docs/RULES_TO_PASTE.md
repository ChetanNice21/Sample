# Rules and indexes to paste (final list, email sign-in security 2026-12-22)

One clean list for the Firebase console, in paste order. **Last rules change: email sign-in security (2026-12-22):
`signedIn()` now also requires a verified email or a phone OTP sign-in. Paste the whole rules again.** No index change.
If you pasted after Phase 3 Step 5, only step 1 below is new; otherwise do steps 1 to 4 once.

`firestore.rules` and `firestore.indexes.json` in git are the source of truth. The full copy at the end of this file is
the current `firestore.rules` (Phase 3 Step 9); if they ever differ, paste the file. No Firebase CLI login is used:
everything is pasted or clicked. The step-by-step history is in the two tables below and in git.

## Do this, in order

1. **Rules:** Firebase console > Firestore Database > Rules. Select all, paste the whole block in section "The full
   rules" below (or the whole `firestore.rules` file), click **Publish**. This one paste covers every unpasted change
   (Prompt 2 Steps 3, 5, 5 review and 6, Phase 2 Steps 2, 3, 5, 6 and 8, Phase 3 Steps 2, 3 and 5, and email sign-in security).
2. **Composite indexes:** Firestore Database > Indexes > Composite > Create index. One at a time, exactly as listed:

   | # | Collection ID | Query scope | Fields (in this order) | Needed by | Required? |
   |---|---|---|---|---|---|
   | 1 | `deliveries` | Collection group | `customerUid` Ascending, `date` Descending | Customer app: Home, Calendar, Bills (the customer's deliveries across vendors) | **Yes** (without it the customer sees no deliveries) |
   | 2 | `paymentClaims` | Collection | `customerUid` Ascending, `createdAt` Descending | Customer "Your recent payments" list | **Yes** (without it that list stays empty; paying still works) |
   | 3 | `deliveries` | Collection | `date` Ascending, `areaId` Ascending, `routeOrder` Ascending | Kept for route-ordered day queries (staff route) | Optional: create it if the console or an error message asks for it |
   | 4 | `ledger` | Collection | `customerId` Ascending, `createdAt` Descending | Kept for a dated customer statement | Optional: no current query needs it |

3. **Single-field exemptions:** Firestore Database > Indexes > Single field > Add exemption.

   | # | Collection ID | Field | Setting | Needed by | Required? |
   |---|---|---|---|---|---|
   | 5 | `members` | `uid` | Collection group scope: Ascending **enabled** | Finding the businesses a user owns or works for, on every sign-in | **Yes** |
   | 6 | `customers` | `phone` | Collection group scope: Ascending enabled | Auto-link by verified phone (phone OTP, switched off) | No, only when phone OTP is turned on (LATER 6) |

   Every other query in the app uses automatic single-field indexes (equality, one range, or two equalities merged),
   so nothing else is created by hand. If the browser console ever shows "The query requires an index" with a link,
   open the link: it creates the right index in one click.

4. Wait until the indexes show **Enabled** (a few minutes), then reload the app.

## What the rules do (summary)

- **Vendor isolation:** all data lives under `businesses/{bid}` with `businessId == bid` on every write; only that
  business's owner reads or writes it. Staff and customers get narrow, listed exceptions only.
- **Staff:** read the day's deliveries in their assigned areas; change only status, reason, note, markedBy, markedAt,
  only on the delivery's own IST day (offline marks up to 3 days late), only their own marks; never customers, rates,
  ledger or bills; never a day the owner credited.
- **Customers (linked by owner approval):** read only records stamped with their uid; write order changes, pauses
  (max 90 days), plan changes and one-time orders before the vendor's IST cutoff; payment claims with deterministic ids
  (create once, re-send only after a rejection); one Not received complaint per delivery day (day started, ≤ 31 days);
  offer views (once, `ordered` flips once); read offers only once `startsAt` has passed (server time).
- **Money:** ledger, bills and rates are create-only. A bill entry is paired with its bill doc (one per customer per
  month); a claim payment `pay_{claimId}` with the confirmed claim; a complaint credit `credit_{id}` with the resolved
  complaint **and with the day's delivery, which must be marked delivered and is then frozen** (Step 8, LATER 36c).
  The only later change allowed on ledger and bills: the one-time `customerUid` stamp (and `sentAt` on bills).
- **Change history (`deliveryLog`):** append-only, written in the mark's batch by the person who marked; owner-read only.
- **Purchase costs (`itemCosts`):** owner only, checked shape; never staff, customers or other vendors.
- **Helpers:** a route takeover (`members/{uid}.takeoverDate`) stops that helper's marks for that day only. Per-helper
  invites are single-use `joinCodes` closed in the owner's approval batch.
- **Join:** a join request needs an active, unexpired code of the right kind and business; the requester cannot edit it,
  the owner decides once, an approved request cannot be withdrawn.
- **Import:** customers' `createdAt` and `source` never change after creation, so an import (or any whole-doc
  overwrite) can never replace an existing customer.
- **Sample data:** only a `demo: true` business can be deleted (with everything under it).
- **Not enforced by the rules (by design):** an offer's audience (societies or selected customers) is applied by the
  customer app; any linked customer of that vendor could read a started offer. Offers hold no private data.
- **Backup and restore** need no extra rules: backups only read; restore writes only what the rules above allow.

## Phase 2 changes in one table (for reference)

| Step | Rules | Indexes |
|---|---|---|
| 1 Free-plan budget | None | None |
| 2 Ledger billing and dues | Ledger entry checks; owner creates bills paired with `bill_` entries; rates with `weekdays`/`cleared` | None |
| 3 UPI payments and claims | `paymentClaims` create/re-send/confirm/reject; `pay_{claimId}` pairing | #2 `paymentClaims` |
| 4 Bills and sending | None | None |
| 5 Schedules, holidays, Not received | 90-day pauses; customer plans and one-time orders before cutoff; complaints and `credit_` pairing; customers read holidays | None |
| 6 Offers | Offer field checks; customers read started offers only; `views` | None |
| 7 Backup and restore | None | None |
| Follow-up Offers | Offer `audience.kind` is `all`, `areas` or `customers` (was `items`); a `customers` audience needs a `customerIds` list of at most 200 | None |
| 8 Review | Credit the day needs the delivery marked delivered and stamped `creditId` in the same batch; a credited delivery's status, lines and extras are frozen for owner and staff | None (the customer deliveries query now orders `date` descending to match index #1 exactly) |

## Phase 3 changes (for reference)

| Step | Rules | Indexes |
|---|---|---|
| 1 Multiple vendors per customer | **None** (nothing to paste). The existing rules already isolate vendors for a customer with several links; Step 1 only added rules tests proving it (tests/rules, "Phase 3 Step 1: one customer, several vendors"). Pause ids are now `{customerId}_{from}_{to}` on the client; the pause rule accepts any id and refuses updates, so a retried "Pause all" can never double a pause | None (the customer deliveries index #1 already covers the All vendors summary) |
| 2 Staff, routes, history | **Paste the whole `firestore.rules` again** (two changes). (1) New `deliveryLog` collection: one append-only record per change, written in the same batch as the mark by the person who made it (staff: only their own marks, only in their areas, `role` `staff`, `kind` `mark`; owner: any kind). Owner-read only; nobody can edit or delete. Why: "who marked what and when" with one small write per change. (2) Staff delivery updates are refused on the day in `members/{uid}.takeoverDate` (the owner covering that helper's route): one extra field read on the member doc the rule already reads, so no extra billed read. Per-helper single-use invite codes need **no rules change** (the owner already may set a code's `active` to false, and a join request already needs an active code). The owner's `members` update rule already allows changing `areaIds` (route order) and `takeoverDate`. Public profile gains `ownerUid` (the owner already writes it). | None (history is read by `date ==` and `deliveryId ==`, single fields) |
| 3 One-time orders and profit | **Paste the whole `firestore.rules` again** (one change). `itemCosts` (optional purchase cost per item) is no longer in the generic owner-managed list; it has its own rule: the owner only may create, update or delete, the doc id must equal `itemId`, keys limited to `businessId, itemId, per ("unit" or "pack"), amount (whole paise, 1 to 100,000,000), packSizeId, updatedAt`. Reads: owner only (the existing owner read rule); staff, customers and other vendors never. Why: costs are private and the shape is checked so a bad write cannot break the profit figures. The profit figures themselves sit in `dailySummaries` (already owner-only). One-time orders need **no rules change** (the existing rule already checks own record, id, 1-20 packs and the cutoff). | None |
| 4 Import and export | None | None |
| 5 Import review | **Paste the whole `firestore.rules` again** (one change). In the owner-managed collections rule, a new function `customerKeysKept(coll)`: an update of an existing `customers` doc may not change `createdAt` or `source` (creates are unchanged; other collections unchanged). Why: the import is create-only, but the rules let the owner write any customer doc, so a second device or tab importing the same rows could overwrite a customer (wiping its dues cache, edits and link). Every whole-doc overwrite carries a new `createdAt`, so it is now refused; ordinary edits (details, dues cache increments, link, remove, restore of the same doc) never touch these two fields. The app retries a refused import batch once after looking the ids up again. Rules tests: "import is create-only" (CI only). | None |
| 6 Hindi and Marathi | None (`users/{uid}.lang` is covered by the existing own-profile rule) | None |
| 7 Design polish | None | None |
| 8 Performance | None | None |
| 9 Final review | **None** (rules checked against every test; added negative tests "Phase 3 Step 9: what nobody may do": staff writes and reads, customers deciding money, join request edits, unpaired payments and credits, another vendor and the Phase 3 collections; CI only) | None (every query checked: single-field ranges or indexes #1 and #2) |
| Email sign-in security (2026-12-22) | **Paste the whole `firestore.rules` again** (one change). `signedIn()`, which every rule starts from, now also needs a trusted identity: `email_verified == true` in the token (Google always; email + password only after the link in the email is opened) or `sign_in_provider == 'phone'` (OTP). An unverified email + password account is treated as signed out everywhere: no business, staff or customer data, no join codes or join requests, not even its own `users/{uid}`. Nothing is matched by email: access stays by uid, and customers still join only by the owner approving a join-code request (no auto-link by email exists). Nothing was loosened. Why: anyone can create an email account with someone else's address. `storage.rules` got the same check (only matters once Storage is turned on). Rules tests: "email + password sign-in: only verified identities touch data" and the storage test (CI only); every existing test now signs in as a verified Google user. | None |

## The full rules

Current `firestore.rules` (email sign-in security, 2026-12-22). Select all inside the block, paste into Firestore > Rules, Publish.

```
rules_version = '2';

// DoorDelee security rules. See docs/PLAN.md §4.
// - Every vendor is a separate business: all data lives under businesses/{bid} and carries businessId == bid.
// - Owner: their own business only. Ledger, rates and bills are create-only (bills: month close on the owner's
//   device, paired with their ledger entry); changeLog and backups are written by functions later.
// - Staff: deliveries in their assigned areas, status fields only; no customers, rates, ledger or bills.
// - Customer: only docs whose customerUid is theirs, plus public info of vendors they are linked to.
// - Joining (Phase 1, no Cloud Functions): look up joinCodes/{code} by get, write a join request,
//   the owner approves it in one batch (customer + link, or staff member doc).
// - Every rule starts from signedIn(), which also requires a verified email or a phone OTP sign-in.
// Tests: tests/rules/firestore.test.ts (run with `npm run test:rules`).
service cloud.firestore {
  match /databases/{database}/documents {

    // A trusted identity: a verified email (Google always is; email + password only after the link in the email is
    // opened) or a phone proved by OTP. An unverified email + password account is treated as signed out everywhere:
    // it can read or write nothing, not even its own users/{uid} doc, until it verifies. Never match people by email.
    function trustedIdentity() {
      return request.auth.token.get('email_verified', false) == true
        || request.auth.token.get('firebase', {}).get('sign_in_provider', '') == 'phone';
    }
    function signedIn() { return request.auth != null && trustedIdentity(); }
    function me() { return request.auth.uid; }
    function bizPath(bid) { return /databases/$(database)/documents/businesses/$(bid); }
    function memberPath(bid) { return /databases/$(database)/documents/businesses/$(bid)/members/$(me()); }
    function linkPath(bid) { return /databases/$(database)/documents/users/$(me())/links/$(bid); }

    function isOwner(bid) { return signedIn() && get(bizPath(bid)).data.ownerUid == me(); }
    function isStaff(bid) {
      return signedIn() && exists(memberPath(bid))
        && get(memberPath(bid)).data.role == 'staff'
        && get(memberPath(bid)).data.status == 'active';
    }
    function staffAreas(bid) { return get(memberPath(bid)).data.areaIds; }
    // Sample ("Try with sample data") businesses carry demo: true from creation. Only they may be deleted.
    function isDemo(bid) { return get(bizPath(bid)).data.get('demo', false) == true; }
    function isLinked(bid) { return signedIn() && exists(linkPath(bid)); }

    function changed() { return request.resource.data.diff(resource.data).affectedKeys(); }
    // New docs carry the business they live in; updates may never move a doc to another business.
    function inBusiness(bid) {
      return request.resource.data.businessId == bid
        && (resource == null || resource.data.businessId == bid);
    }
    // Client clocks may be off, and offline writes reach the server late: allow past times, not the future.
    function notFuture(t) { return t is timestamp && t <= request.time + duration.value(10, 'm'); }

    // Join requests: businesses/{bid}/joinRequests/{uid}, one per user per business.
    function requestPath(bid, uid) { return /databases/$(database)/documents/businesses/$(bid)/joinRequests/$(uid); }
    // The owner's approval batch: the request is approved (after this write) for this user and kind.
    function approvedAfter(bid, uid, kind) {
      let r = getAfter(requestPath(bid, uid)).data;
      return r.status == 'approved' && r.uid == uid && r.kind == kind;
    }

    // ---------- Users ----------
    match /users/{userId} {
      allow read: if signedIn() && me() == userId;
      // Created by the client after sign-in. phoneVerified can only ever be set by a server
      // (OTP sign-in, Phase 2+), never by the client.
      allow create: if signedIn() && me() == userId && request.resource.data.get('phoneVerified', false) == false;
      allow update: if signedIn() && me() == userId
        && request.resource.data.get('phoneVerified', false) == resource.data.get('phoneVerified', false);
      allow delete: if false;

      // A customer's link to a vendor. Created by that vendor's owner when approving the
      // user's join request, in the same batch. The user cannot link themselves.
      match /links/{bid} {
        allow read: if signedIn() && me() == userId;
        allow create: if isOwner(bid)
          && approvedAfter(bid, userId, 'customer')
          && request.resource.data.businessId == bid
          && request.resource.data.customerId == getAfter(requestPath(bid, userId)).data.customerId;
        allow update, delete: if false;
      }
    }

    // Join codes: any signed-in user may look one up by its exact code (get), never list them.
    // The doc carries the vendor name and the areas list the join form (X1) needs.
    match /joinCodes/{code} {
      allow get: if signedIn();
      allow list: if false;
      allow create: if code.matches('^[0-9]{6}$')
        && isOwner(request.resource.data.businessId)
        && request.resource.data.createdBy == me()
        && request.resource.data.kind in ['customer', 'staff']
        && request.resource.data.active == true
        && (request.resource.data.expiresAt == null || request.resource.data.expiresAt is timestamp);
      allow update: if isOwner(resource.data.businessId)
        && changed().hasOnly(['active', 'areas', 'businessName', 'expiresAt']);
      allow delete: if isOwner(resource.data.businessId);
    }
    // Phase 2 functions only.
    match /rateLimits/{id} { allow read, write: if false; }

    // ---------- Collection-group reads for customers and members ----------
    // These also cover the same docs read directly under businesses/{bid}.
    function ownRecord() { return signedIn() && resource.data.customerUid == me(); }
    match /{path=**}/deliveries/{id} { allow read: if ownRecord(); }
    match /{path=**}/plans/{id} { allow read: if ownRecord(); }
    match /{path=**}/orderChanges/{id} { allow read: if ownRecord(); }
    match /{path=**}/pauses/{id} { allow read: if ownRecord(); }
    match /{path=**}/ledger/{id} { allow read: if ownRecord(); }
    match /{path=**}/bills/{id} { allow read: if ownRecord(); }
    match /{path=**}/paymentClaims/{id} { allow read: if ownRecord(); }
    match /{path=**}/complaints/{id} { allow read: if ownRecord(); }
    match /{path=**}/oneTimeOrders/{id} { allow read: if ownRecord(); }
    match /{path=**}/notifications/{id} { allow read: if signedIn() && resource.data.toUid == me(); }
    // Lets a signed-in user find the businesses they own or work for.
    match /{path=**}/members/{mid} { allow read: if signedIn() && resource.data.uid == me(); }

    // ---------- Businesses ----------
    match /businesses/{bid} {
      allow read: if isOwner(bid);
      // Created together with the owner's members/{uid} doc in one batch.
      allow create: if signedIn()
        && request.resource.data.ownerUid == me()
        && request.resource.data.businessId == bid
        && getAfter(memberPath(bid)).data.role == 'owner';
      allow update: if isOwner(bid)
        && !changed().hasAny(['ownerUid', 'businessId', 'demo']);
      allow delete: if isOwner(bid) && isDemo(bid);

      // Owner reads everything in their business, at any depth. A sample business can also be
      // deleted whole (ledger, rates and the rest included); a real one never can.
      match /{document=**} {
        allow read: if isOwner(bid);
        allow delete: if isOwner(bid) && isDemo(bid);
      }

      // Plain owner-managed collections.
      function ownerManaged(coll) {
        return coll in ['items', 'areas', 'customers', 'plans', 'orderChanges', 'pauses', 'holidays', 'dailySummaries'];
      }
      // A customer's createdAt and source are set once, when the customer is created. Every edit (details, dues cache,
      // link, remove, restore of the same doc) leaves them alone, so a whole-doc overwrite of an existing customer
      // (an import or a new-customer save racing on another device) carries a new createdAt and is refused.
      function customerKeysKept(coll) {
        return coll != 'customers' || resource == null || !changed().hasAny(['createdAt', 'source']);
      }
      match /{coll}/{docId} {
        allow create, update: if ownerManaged(coll) && isOwner(bid) && inBusiness(bid) && customerKeysKept(coll);
        allow delete: if ownerManaged(coll) && isOwner(bid);
      }

      // Purchase cost per item (optional, for the profit estimate). Owner only: readable by no one else (the owner's
      // read comes from the path=** rule above), never by staff or customers. Shape and size are checked.
      match /itemCosts/{itemId} {
        function costOk(d) {
          return d.keys().hasOnly(['businessId', 'itemId', 'per', 'amount', 'packSizeId', 'updatedAt'])
            && d.businessId == bid && d.itemId == itemId
            && d.per in ['unit', 'pack']
            && d.amount is int && d.amount > 0 && d.amount <= 100000000
            && (d.get('packSizeId', null) == null || d.packSizeId is string);
        }
        allow create, update: if isOwner(bid) && costOk(request.resource.data);
        allow delete: if isOwner(bid);
      }

      match /public/{docId} {
        allow read: if isOwner(bid) || isStaff(bid) || isLinked(bid);
        allow write: if isOwner(bid) && inBusiness(bid);
      }

      match /members/{mid} {
        allow read: if isOwner(bid) || (signedIn() && mid == me());
        // The owner's own member doc, created in the same batch as the business.
        allow create: if signedIn() && mid == me()
          && getAfter(bizPath(bid)).data.ownerUid == me()
          && request.resource.data.role == 'owner'
          && request.resource.data.uid == me()
          && request.resource.data.businessId == bid;
        // Staff join: the owner creates the member doc in the batch that approves the request.
        allow create: if isOwner(bid) && mid != me()
          && approvedAfter(bid, mid, 'staff')
          && request.resource.data.role == 'staff'
          && request.resource.data.uid == mid
          && request.resource.data.businessId == bid
          && request.resource.data.status == 'active';
        allow update: if isOwner(bid) && mid != me() && inBusiness(bid)
          && request.resource.data.role == 'staff' && request.resource.data.uid == mid;
        allow delete: if isOwner(bid) && mid != me();
      }

      // ---------- Join requests (doc id = requester uid) ----------
      match /joinRequests/{rid} {
        function codeOk(d) {
          let c = get(/databases/$(database)/documents/joinCodes/$(d.code)).data;
          return c.businessId == bid && c.active == true
            && (c.expiresAt == null || c.expiresAt > request.time)
            && c.kind == d.kind
            && c.get('customerId', null) == d.get('customerId', null);
        }
        allow get: if signedIn() && rid == me();
        allow create: if signedIn() && rid == me() && !isOwner(bid)
          && request.resource.data.keys().hasOnly(['businessId', 'uid', 'code', 'kind', 'customerId', 'name',
               'areaId', 'wingId', 'flat', 'houseNo', 'status', 'createdAt'])
          && request.resource.data.businessId == bid
          && request.resource.data.uid == me()
          && request.resource.data.status == 'pending'
          && request.resource.data.name is string
          && request.resource.data.name.size() > 1 && request.resource.data.name.size() <= 80
          && request.resource.data.code is string
          && codeOk(request.resource.data);
        // The owner approves or rejects, once.
        allow update: if isOwner(bid)
          && resource.data.status == 'pending'
          && changed().hasOnly(['status', 'customerId', 'decidedAt', 'decidedBy'])
          && request.resource.data.status in ['approved', 'rejected']
          && request.resource.data.decidedBy == me();
        // The requester may withdraw a pending or rejected request (and ask again).
        allow delete: if signedIn() && rid == me() && resource.data.status != 'approved';
      }

      match /items/{id} { allow read: if isStaff(bid) || isLinked(bid); }
      // Upcoming holidays and out-of-stock days: linked customers see them in their calendar (no secrets in them).
      match /holidays/{id} { allow read: if isLinked(bid); }
      match /areas/{id} { allow read: if isStaff(bid); }
      // Current rates are visible to linked customers. Purchase cost (itemCosts) never is.
      match /rates/{id} {
        allow read: if isLinked(bid);
        // weekdays (ISO 1-7) makes a day-specific rate (e.g. Sunday); cleared ends one (amount 0).
        allow create: if isOwner(bid) && inBusiness(bid)
          && request.resource.data.amount is int && request.resource.data.amount >= 0
          && request.resource.data.effectiveFrom is string
          && (request.resource.data.get('weekdays', null) == null
              || (request.resource.data.weekdays is list && request.resource.data.weekdays.size() <= 7
                  && request.resource.data.weekdays.hasOnly([1, 2, 3, 4, 5, 6, 7])))
          && request.resource.data.get('cleared', false) is bool;
        allow update, delete: if false;
      }
      match /customers/{id} {
        allow read: if signedIn() && resource.data.get('linkedUid', null) == me();
      }

      // ---------- Deliveries: one record per customer per day ----------
      match /deliveries/{id} {
        // The IST calendar day (YYYY-MM-DD) a timestamp falls on. India-only app: fixed +05:30, no DST.
        function sameIstDay(day, t) {
          let ist = t + duration.value(330, 'm');
          return int(day[0:4]) == ist.year() && int(day[5:7]) == ist.month() && int(day[8:10]) == ist.day();
        }
        function markOk(d) {
          return (d.get('reason', null) == null || d.reason in ['Door locked', 'Customer said no', 'Out of stock', 'Other'])
            && (d.get('note', null) == null || (d.note is string && d.note.size() <= 300));
        }
        allow read: if isStaff(bid) && resource.data.areaId in staffAreas(bid);
        allow create: if isOwner(bid) && inBusiness(bid)
          && request.resource.data.date is string && id == request.resource.data.date + '_' + request.resource.data.customerId
          && (request.resource.data.get('markedAt', null) == null || notFuture(request.resource.data.markedAt));
        // builtAt is stamped when the sheet creates the doc and never changes, so a second sheet build
        // (another device, or one made offline) that would overwrite the doc is rejected instead of wiping marks.
        // A day credited from a Not received complaint (creditId, stamped in the credit batch) is frozen: its status,
        // lines and extras never change again, so it cannot be taken off the bill a second time.
        function creditFrozen() {
          return resource.data.get('creditId', null) != null && changed().hasAny(['status', 'lines', 'extras', 'creditId']);
        }
        allow update: if isOwner(bid) && inBusiness(bid)
          && !changed().hasAny(['builtAt', 'date', 'customerId'])
          && !creditFrozen()
          && markOk(request.resource.data)
          && (request.resource.data.get('markedAt', null) == null || notFuture(request.resource.data.markedAt));
        allow delete: if false;
        // Staff mark delivered / not delivered / back to pending (undo), only their own marks, and only on
        // the delivery's own day: markedAt must fall on that IST day and be under 3 days old (late offline sync).
        allow update: if isStaff(bid)
          && resource.data.areaId in staffAreas(bid)
          && resource.data.get('creditId', null) == null
          // The owner took this helper's route over for that day (members/{uid}.takeoverDate): the helper's marks stop.
          && get(memberPath(bid)).data.get('takeoverDate', '') != resource.data.date
          && changed().hasOnly(['status', 'reason', 'note', 'markedBy', 'markedAt'])
          && request.resource.data.status in ['delivered', 'notDelivered', 'pending']
          && request.resource.data.markedBy == me()
          && notFuture(request.resource.data.markedAt)
          && request.resource.data.markedAt > request.time - duration.value(3, 'd')
          && sameIstDay(resource.data.date, request.resource.data.markedAt)
          && markOk(request.resource.data)
          && (resource.data.status == 'pending' || resource.data.markedBy == me());
      }

      // ---------- Change history: one small append-only record per change (Phase 3 Step 2) ----------
      // Written in the same batch as the change by the person who made it; only the owner reads it (members never do).
      match /deliveryLog/{id} {
        function logOk(d) {
          return d.keys().hasOnly(['businessId', 'date', 'kind', 'by', 'byName', 'role', 'at', 'deliveryId', 'customerName',
                 'spot', 'areaId', 'status', 'reason', 'note', 'count', 'helperName'])
            && d.keys().hasAll(['businessId', 'date', 'kind', 'by', 'byName', 'role', 'at'])
            && d.businessId == bid && d.by == me() && notFuture(d.at)
            && d.date is string && d.date.size() == 10
            && d.byName is string && d.byName.size() <= 60
            && d.kind in ['mark', 'bulk', 'edit', 'takeover', 'giveback']
            && d.get('status', 'pending') in ['pending', 'delivered', 'notDelivered']
            && (d.get('deliveryId', null) == null || (d.deliveryId is string && d.deliveryId.size() <= 80))
            && (d.get('customerName', null) == null || (d.customerName is string && d.customerName.size() <= 80))
            && (d.get('spot', null) == null || (d.spot is string && d.spot.size() <= 40))
            && (d.get('helperName', null) == null || (d.helperName is string && d.helperName.size() <= 60))
            && markOk(d)
            && (d.get('count', 0) is int && d.get('count', 0) <= 1000);
        }
        // Same limits as a delivery mark on reason and note.
        function markOk(d) {
          return (d.get('reason', null) == null || d.reason in ['Door locked', 'Customer said no', 'Out of stock', 'Other'])
            && (d.get('note', null) == null || (d.note is string && d.note.size() <= 300));
        }
        allow create: if isOwner(bid) && request.resource.data.role == 'owner' && logOk(request.resource.data);
        allow create: if isStaff(bid) && request.resource.data.role == 'staff'
          && request.resource.data.kind == 'mark'
          && request.resource.data.get('areaId', '') in staffAreas(bid)
          && logOk(request.resource.data);
        allow update, delete: if false;
      }

      // ---------- Customer changes: tomorrow's order, skips and pauses (Phase 1: the cutoff lives here) ----------
      // The vendor's cutoff is on public/profile (cutoffMin, cutoffApplies), copied there by the owner.
      // A change for day D is accepted only while request.time is before the cutoff of D: the evening before
      // ('nightBefore', the default) or the day itself ('sameDay'), at cutoffMin, India time (+05:30).
      function cutoffOpen(day) {
        let p = get(/databases/$(database)/documents/businesses/$(bid)/public/profile).data;
        let midnightUtc = timestamp.date(int(day[0:4]), int(day[5:7]), int(day[8:10]));
        let closes = midnightUtc - duration.value(330, 'm') + duration.value(p.get('cutoffMin', 1260), 'm');
        return request.time < (p.get('cutoffApplies', 'nightBefore') == 'sameDay' ? closes : closes - duration.value(24, 'h'));
      }
      function isDay(s) { return s is string && s.matches('^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'); }
      function ownChange(d) {
        return isLinked(bid) && d.businessId == bid && d.customerUid == me()
          && d.customerId == get(linkPath(bid)).data.customerId;
      }
      match /orderChanges/{id} {
        function changeOk(d) {
          return ownChange(d) && d.keys().hasOnly(['businessId', 'date', 'customerId', 'customerUid', 'skip', 'lines', 'updatedAt'])
            && isDay(d.date) && id == d.date + '_' + d.customerId
            && d.skip is bool && d.lines is list && d.lines.size() <= 10
            && cutoffOpen(d.date);
        }
        allow create: if changeOk(request.resource.data);
        allow update: if changeOk(request.resource.data) && resource.data.customerUid == me();
        // Back to the regular order: delete the change, also only before the cutoff.
        allow delete: if signedIn() && resource.data.customerUid == me() && cutoffOpen(resource.data.date);
      }
      match /pauses/{id} {
        allow create: if ownChange(request.resource.data)
          && request.resource.data.keys().hasOnly(['businessId', 'customerId', 'customerUid', 'from', 'to', 'by', 'createdAt'])
          && request.resource.data.by == 'customer'
          && isDay(request.resource.data.from) && isDay(request.resource.data.to)
          && request.resource.data.from <= request.resource.data.to
          // At most 90 days, from and to included (app/shared MAX_PAUSE_DAYS): to - from <= 89 days.
          && (timestamp.date(int(request.resource.data.to[0:4]), int(request.resource.data.to[5:7]), int(request.resource.data.to[8:10]))
              - timestamp.date(int(request.resource.data.from[0:4]), int(request.resource.data.from[5:7]), int(request.resource.data.from[8:10]))).seconds() <= 89 * 86400
          && cutoffOpen(request.resource.data.from);
        // Cancel a pause that has not started yet.
        allow delete: if signedIn() && resource.data.customerUid == me() && resource.data.by == 'customer'
          && cutoffOpen(resource.data.from);
      }

      // ---------- Customer plan change (C4): a plan doc {customerId}_{from} starting on a day that is still open ----------
      // The same cutoff as an order change. The owner's own plan writes (collection rule above) are unaffected. Item and
      // pack ids are not checked here (a list cannot be walked in rules); the sheet skips unknown items and clamps packs.
      match /plans/{id} {
        function planOk(d) {
          return ownChange(d)
            && d.keys().hasOnly(['businessId', 'customerId', 'customerUid', 'effectiveFrom', 'schedule', 'items', 'by'])
            && isDay(d.effectiveFrom) && id == d.customerId + '_' + d.effectiveFrom
            && d.get('by', 'customer') == 'customer'
            && d.items is list && d.items.size() >= 1 && d.items.size() <= 10
            && d.schedule.kind in ['daily', 'alternate', 'weekdays', 'sundays']
            && cutoffOpen(d.effectiveFrom);
        }
        allow create: if planOk(request.resource.data);
        allow update: if planOk(request.resource.data) && resource.data.customerUid == me();
        // Take back a plan change the customer made, before it starts.
        allow delete: if signedIn() && resource.data.customerUid == me() && resource.data.get('by', null) == 'customer' && cutoffOpen(resource.data.effectiveFrom);
      }

      // ---------- One-time orders: id {date}_{customerId}_{itemId}_{packSizeId}, before that day's cutoff ----------
      match /oneTimeOrders/{id} {
        function orderOk(d) {
          return ownChange(d) && d.keys().hasOnly(['businessId', 'date', 'customerId', 'customerUid', 'itemId', 'packSizeId', 'packs', 'createdAt'])
            && isDay(d.date) && d.itemId is string && d.packSizeId is string
            && id == d.date + '_' + d.customerId + '_' + d.itemId + '_' + d.packSizeId
            && d.packs is int && d.packs >= 1 && d.packs <= 20
            && d.createdAt == request.time
            && cutoffOpen(d.date);
        }
        allow create: if orderOk(request.resource.data);
        allow update: if orderOk(request.resource.data) && resource.data.customerUid == me();
        allow delete: if signedIn() && resource.data.customerUid == me() && cutoffOpen(resource.data.date);
      }

      // ---------- Offers: text, colour and icon banners (no images). Owner writes; linked customers read once started ----------
      // startsAt is checked against server time here, so a scheduled offer cannot be read early by changing a device
      // clock. Customers must query with `startsAt <= now` (the app does). The audience (all, societies, selected customers) is
      // applied by the customer app; the rules only guarantee vendor isolation and the schedule.
      match /offers/{oid} {
        function offerOk(d) {
          return d.businessId == bid
            && d.title is string && d.title.size() > 0 && d.title.size() <= 80
            && d.message is string && d.message.size() <= 500
            && d.get('offerText', '') is string && d.get('offerText', '').size() <= 80
            && d.color in ['amber', 'green', 'red', 'neutral']
            && d.icon in ['megaphone', 'tag', 'sparkles', 'milk', 'gift']
            && d.startsAt is timestamp && isDay(d.validTill)
            && d.audience.kind in ['all', 'areas', 'customers']
            && (d.audience.kind != 'customers' || (d.audience.customerIds is list && d.audience.customerIds.size() <= 200))
            && d.reach is int && d.reach >= 0;
        }
        allow create, update: if isOwner(bid) && offerOk(request.resource.data) && inBusiness(bid);
        allow delete: if isOwner(bid);
        allow read: if isLinked(bid) && resource.data.startsAt <= request.time;

        // One small doc per customer per offer: "saw it" on first view, "ordered" once. Counted by the owner
        // (count queries), so there is no shared counter to hot-spot.
        match /views/{cid} {
          allow create: if ownChange(request.resource.data)
            && cid == request.resource.data.customerId
            && request.resource.data.keys().hasOnly(['businessId', 'offerId', 'customerId', 'customerUid', 'ordered', 'seenAt', 'orderedAt'])
            && request.resource.data.offerId == oid
            && request.resource.data.seenAt == request.time
            && request.resource.data.ordered is bool
            && (request.resource.data.ordered == false || request.resource.data.orderedAt == request.time)
            && get(/databases/$(database)/documents/businesses/$(bid)/offers/$(oid)).data.startsAt <= request.time;
          allow update: if signedIn() && resource.data.customerUid == me()
            && changed().hasOnly(['ordered', 'orderedAt'])
            && resource.data.ordered == false && request.resource.data.ordered == true
            && request.resource.data.orderedAt == request.time;
        }
      }

      // ---------- "Not received" complaints: id {date}_{customerId}; customers create once, the owner resolves once ----------
      match /complaints/{id} {
        function deliveryAfter() { return getAfter(/databases/$(database)/documents/businesses/$(bid)/deliveries/$(id)).data; }
        function dayStartIst(day) {
          return timestamp.date(int(day[0:4]), int(day[5:7]), int(day[8:10])) - duration.value(330, 'm');
        }
        function complaintOk(d) {
          return ownChange(d)
            && d.keys().hasOnly(['businessId', 'customerId', 'customerUid', 'customerName', 'date', 'reason', 'note', 'status', 'createdAt'])
            && isDay(d.date) && id == d.date + '_' + d.customerId
            && d.status == 'open'
            && d.reason in ['Not delivered', 'Less quantity', 'Wrong item', 'Other']
            && d.customerName is string && d.customerName.size() <= 80
            && (d.get('note', null) == null || (d.note is string && d.note.size() <= 200))
            && d.createdAt == request.time
            // About a day that has started (India time) and is at most 31 days old, and that has a delivery record.
            && request.time >= dayStartIst(d.date) && request.time < dayStartIst(d.date) + duration.value(31, 'd')
            && exists(/databases/$(database)/documents/businesses/$(bid)/deliveries/$(d.date + '_' + d.customerId));
        }
        allow create: if complaintOk(request.resource.data);
        // The owner decides once: credit (with its ledger entry credit_{id} in the same batch) or close. A credit also
        // needs the day's delivery (same id) to be marked delivered, i.e. billed, and stamped creditId in that batch,
        // which freezes it, so a day can never be both credited and left off the bill.
        allow update: if isOwner(bid)
          && resource.data.status == 'open'
          && changed().hasOnly(['status', 'resolution', 'creditedPaise', 'ledgerEntryId', 'decidedAt', 'decidedBy'])
          && request.resource.data.status == 'resolved'
          && request.resource.data.decidedBy == me()
          && request.resource.data.resolution in ['credited', 'dismissed']
          && (request.resource.data.resolution == 'dismissed'
              || (request.resource.data.creditedPaise is int
                  && request.resource.data.creditedPaise > 0 && request.resource.data.creditedPaise <= 100000000
                  && request.resource.data.ledgerEntryId == 'credit_' + id
                  && getAfter(/databases/$(database)/documents/businesses/$(bid)/ledger/$('credit_' + id)).data.amountPaise == -request.resource.data.creditedPaise
                  && getAfter(/databases/$(database)/documents/businesses/$(bid)/ledger/$('credit_' + id)).data.get('complaintId', null) == id
                  && deliveryAfter().status == 'delivered'
                  && deliveryAfter().get('creditId', null) == id));
        allow delete: if false;
      }

      // ---------- Money: append-only ledger ----------
      // Debits are positive, credits negative, never zero. period: "before" or YYYY-MM (payments: month received).
      // A bill entry has the deterministic id bill_{customerId}_{month} and is written in the same batch as its bill
      // doc, so a month can be billed only once per customer (create-only: a second write is an update and fails).
      // The customer's dues cache (customers/{id}.dues, duePaise, dueSince) is updated by the owner in the same batch.
      function billPath(billId) { return /databases/$(database)/documents/businesses/$(bid)/bills/$(billId); }
      function entryOk(d) {
        return d.amountPaise is int && d.amountPaise != 0
          && d.type in ['bill', 'payment', 'openingDue', 'adjustment', 'reversal']
          && d.period is string && (d.period == 'before' || d.period.matches('^20[0-9]{2}-(0[1-9]|1[0-2])$'))
          && (d.type != 'payment' || d.amountPaise < 0)
          && (!(d.type in ['bill', 'openingDue']) || d.amountPaise > 0)
          && (d.get('note', null) == null || (d.note is string && d.note.size() <= 300));
      }
      function claimPath(cid) { return /databases/$(database)/documents/businesses/$(bid)/paymentClaims/$(cid); }
      match /ledger/{id} {
        // A payment from a customer's claim: id pay_{claimId}, written in the batch that confirms that claim, for the
        // amount the owner confirmed. Create-only, so a claim reaches the ledger once even from two devices.
        function claimEntryOk(d) {
          return d.claimId is string && id == 'pay_' + d.claimId && d.type == 'payment'
            && getAfter(claimPath(d.claimId)).data.status == 'confirmed'
            && getAfter(claimPath(d.claimId)).data.customerId == d.customerId
            && getAfter(claimPath(d.claimId)).data.confirmedPaise == -d.amountPaise;
        }
        // "Credit the day": id credit_{complaintId}, a negative adjustment written in the batch that resolves that complaint
        // as credited for exactly this amount. Create-only, so a complaint is credited once even from two devices.
        function creditEntryOk(d) {
          let cp = getAfter(/databases/$(database)/documents/businesses/$(bid)/complaints/$(d.complaintId)).data;
          return d.complaintId is string && id == 'credit_' + d.complaintId
            && d.type == 'adjustment' && d.amountPaise < 0
            && cp.status == 'resolved' && cp.resolution == 'credited'
            && cp.customerId == d.customerId && cp.creditedPaise == -d.amountPaise;
        }
        allow create: if isOwner(bid) && inBusiness(bid)
          && entryOk(request.resource.data)
          && request.resource.data.createdBy == me()
          && (request.resource.data.type != 'bill'
              || (id == 'bill_' + request.resource.data.customerId + '_' + request.resource.data.period
                  && existsAfter(billPath(request.resource.data.customerId + '_' + request.resource.data.period))))
          && (request.resource.data.get('claimId', null) == null || claimEntryOk(request.resource.data))
          && (request.resource.data.get('complaintId', null) == null || creditEntryOk(request.resource.data));
        // The only change ever allowed: stamping customerUid once, when the customer links.
        allow update: if isOwner(bid) && stampsCustomerUid();
        allow delete: if false;
      }
      function stampsCustomerUid() {
        return changed().hasOnly(['customerUid'])
          && resource.data.get('customerUid', null) == null
          && request.resource.data.customerUid is string;
      }
      // Bills: one stored snapshot per customer per closed month, written by the owner's month close (no Functions
      // on the free plan) together with its ledger entry, whose amount must equal the bill's charges. Afterwards the
      // owner only records when it was sent (and the one-time customerUid stamp).
      match /bills/{id} {
        allow create: if isOwner(bid) && inBusiness(bid)
          && request.resource.data.month is string
          && id == request.resource.data.customerId + '_' + request.resource.data.month
          && request.resource.data.ledgerEntryId == 'bill_' + id
          && request.resource.data.charges is int && request.resource.data.charges > 0
          && getAfter(/databases/$(database)/documents/businesses/$(bid)/ledger/$('bill_' + id)).data.amountPaise == request.resource.data.charges;
        allow update: if isOwner(bid) && (changed().hasOnly(['sentAt']) || stampsCustomerUid());
        allow delete: if false;
      }
      // ---------- Payment claims ("I have paid"): customers claim, only the owner moves money ----------
      // The id is deterministic, so a double tap or an offline replay is the same doc: {customerId}_u{UTR}, or
      // {customerId}_{paidOn}_{amountPaise} without a UTR. Customers create (or re-send a rejected claim) and never
      // write the ledger. The owner confirms (with the ledger entry pay_{id} in the same batch) or rejects, once.
      match /paymentClaims/{id} {
        function claimOk(d) {
          return ownChange(d)
            && d.keys().hasOnly(['businessId', 'customerId', 'customerUid', 'customerName', 'amountPaise', 'utr', 'paidOn', 'note', 'status', 'createdAt'])
            && d.status == 'claimed'
            && d.amountPaise is int && d.amountPaise > 0 && d.amountPaise <= 100000000
            && isDay(d.paidOn)
            && d.customerName is string && d.customerName.size() <= 80
            && (d.get('note', null) == null || (d.note is string && d.note.size() <= 200))
            && d.createdAt == request.time
            && (d.get('utr', null) == null
                ? id == d.customerId + '_' + d.paidOn + '_' + string(d.amountPaise)
                : (d.utr is string && d.utr.matches('^[A-Z0-9]{6,35}$') && id == d.customerId + '_u' + d.utr));
        }
        allow create: if claimOk(request.resource.data);
        // Re-send after the owner said "not received" (same id). A claimed or confirmed claim can never be re-sent.
        allow update: if claimOk(request.resource.data)
          && resource.data.customerUid == me() && resource.data.status == 'rejected';
        // Confirm: together with its ledger entry (same batch), for the amount actually received.
        allow update: if isOwner(bid)
          && resource.data.status == 'claimed'
          && changed().hasOnly(['status', 'decidedAt', 'decidedBy', 'confirmedPaise', 'ledgerEntryId'])
          && request.resource.data.status == 'confirmed'
          && request.resource.data.decidedBy == me()
          && request.resource.data.confirmedPaise is int
          && request.resource.data.confirmedPaise > 0 && request.resource.data.confirmedPaise <= 100000000
          && request.resource.data.ledgerEntryId == 'pay_' + id
          && getAfter(/databases/$(database)/documents/businesses/$(bid)/ledger/$('pay_' + id)).data.get('claimId', null) == id;
        // Reject ("Not received"): no money moves.
        allow update: if isOwner(bid)
          && resource.data.status == 'claimed'
          && changed().hasOnly(['status', 'decidedAt', 'decidedBy', 'rejectReason'])
          && request.resource.data.status == 'rejected'
          && request.resource.data.decidedBy == me()
          && (request.resource.data.get('rejectReason', null) == null
              || (request.resource.data.rejectReason is string && request.resource.data.rejectReason.size() <= 200));
        allow delete: if false;
      }
      match /notifications/{id} {
        allow update: if signedIn() && resource.data.toUid == me() && changed().hasOnly(['read']);
      }

      // dailySummaries: derived snapshots rewritten by the owner's device in Phase 1 (a function in Phase 2).
      // changeLog, backups: function-written (Phase 2+), owner-read (above).
    }
  }
}
```
