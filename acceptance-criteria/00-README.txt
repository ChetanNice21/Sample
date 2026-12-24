DOORDELEE ACCEPTANCE CRITERIA
File 00: Read me first
Written 24 December 2026 from the code at commit 20a16b7. 22 files, 1563 acceptance criteria (ACs).
============================================================

--- How to read an AC ---

AC-05-012 means file 05, criterion 12.
Role    who does it
Screen  the page address (:bid is the business id), or none for a calculation or a server rule
Given   the situation before
When    what the person does
Then    what must happen. If this is what you see, the AC passes.
Status  how far it is built and proven
Source  where it comes from in the code or the documents

Text in quotes is the exact English text on the screen. In files 08, 09, 12 and 13 "Rs" stands for the rupee sign.
Where the app differs from the brief, the AC says what the app does today, and file 22 lists the difference.

--- Status ---

BUILT, unit tested                       an automatic test in the project covers it (not run again for this)
BUILT, not tested with a real account    it is in the code, but nobody has tried it signed in
BUILT, rules test written but never run  a server rule; its test has never run on GitHub
BUILT, no rules test found               a server rule with no test
PARTLY BUILT                             some of it is missing; the AC says what
BUILT ANOTHER WAY                        it works differently from the brief
SWITCHED OFF                             the code exists but a setting turns it off
DOCUMENTED, not done yet                 a written step nobody has done yet
NOT BUILT / NOT PROVEN / KNOWN PROBLEM   used in file 22

Important: these files were written by reading the code. No AC was checked by using the app.

Count by status:
  1001  BUILT, not tested with a real account
   220  BUILT, unit tested
   147  BUILT, rules test written but never run
    65  PARTLY BUILT
    43  DOCUMENTED, not done yet
    32  KNOWN PROBLEM
    24  NOT BUILT
    17  SWITCHED OFF
     7  BUILT ANOTHER WAY
     5  NOT PROVEN
     2  BUILT, no rules test found

--- Files ---

01-sign-in-and-accounts.txt            75   Sign-in and accounts
02-owner-setup-wizard.txt             103   Owner setup wizard
03-customers.txt                       89   Customers (owner side)
04-joining-and-invites.txt             75   Joining and invites
05-today-deliveries.txt               101   Today's deliveries
06-helpers-and-routes.txt              59   Helpers and routes
07-customer-app.txt                   142   Customer app
08-billing-and-ledger.txt              81   Billing and ledger
09-payments-upi.txt                    52   Payments and UPI
10-complaints-and-credits.txt          50   Complaints and credits
11-offers-and-notifications.txt        85   Offers and notifications
12-dashboard-and-profit.txt            34   Dashboard and profit
13-settings-rates-holidays.txt         45   Settings, rates and holidays
14-import-and-export.txt               88   Import and export
15-backup-and-restore.txt             104   Backup and restore
16-offline-and-sync.txt                53   Offline and sync
17-languages.txt                       38   Languages
18-themes-and-design.txt               47   Themes and design
19-security-and-privacy.txt            68   Security and privacy
20-performance-and-free-plan.txt       40   Speed and the free plan
21-deploy-and-recovery.txt             42   Tests in CI, deploy and recovery
22-not-built-or-switched-off.txt       92   Not built, switched off or simplified
TOTAL                                1563

--- Where to start testing ---

1. File 22 first: what is missing and the known problems.
2. Files 01, 02, 04: sign in, set up a business, join as helper and customer.
3. Files 05, 06, 16: mark deliveries, online and offline.
4. Files 07 to 10: customer changes, bills, payments, complaints.
5. The rest. Write problems in docs/BUGS.md with the AC number (that file is still to be created, see PENDING.md).

--- Coverage map: screens ---

/                                 01
/welcome                          01
/join                             04
/join/:code                       04
/pay                              09
/switch                           01
/appearance                       18
/o/setup                          02
/o/:bid/setup                     02
/o/:bid/setup/:step               02
/o/:bid (owner frame)             05
/o/:bid/today                     05
/o/:bid/customers                 03, 04
/o/:bid/customers/new             03
/o/:bid/customers/import          14
/o/:bid/customers/:id             03
/o/:bid/customers/:id/edit        03
/o/:bid/customers/:id/bill        08
/o/:bid/customers/:id/pay         09
/o/:bid/claims/:claimId           09
/o/:bid/billing                   08
/o/:bid/billing/send              08
/o/:bid/dashboard                 12
/o/:bid/settings                  13
/o/:bid/settings/rates            13
/o/:bid/settings/holidays         13
/o/:bid/settings/profit           12
/o/:bid/settings/export           14
/o/:bid/settings/backup           15
/o/:bid/settings/helpers          04, 06
/o/:bid/route/:uid                06
/o/:bid/history                   05
/o/:bid/complaints                10
/o/:bid/offers                    11
/o/:bid/offers/new                11
/o/:bid/offers/:id                11
/s/:bid/*                         06
/c (customer frame)               07
/c/home                           07
/c/calendar                       07
/c/pause                          07
/c/order                          07
/c/not-received                   10
/c/bills                          07
/c/pay                            09
/c/offers                         11
/c/offers/:id                     11
/c/notifications                  11
/c/profile                        07
/design-system                    18

--- Coverage map: product brief sections ---

1 Every vendor is separate        19, 07, 08
2 Roles                           19, 05, 06, 07
3 Login                           01, 04
4 Setup wizard and add customer   02, 03, 14
5 Today's deliveries              05, 06, 16
6 Customer app                    07, 10
7 UPI payments                    09
8 Dues and billing                08
9 Dashboard and customers         12, 03
10 Backup and restore             15
11 Offers                         11
12 Notifications                  11, 22
13 Settings                       13, 14, 17
14 UX and design                  18
15 Tech stack                     16, 19, 20, 21
16 Build phases                   all files, 22
17 Edge cases                     07, 08, 19, 22

--- Coverage map: server rules ---

users, links                                19, 01, 04
joinCodes, joinRequests, rateLimits         19, 04
businesses, public, members                 19, 02, 06
items, areas, customers, plans              19, 02, 03, 07
rates, itemCosts, holidays                  19, 13, 12
deliveries, deliveryLog, dailySummaries     19, 05, 06, 12
orderChanges, pauses, oneTimeOrders         19, 07
offers, views, notifications                19, 11
complaints                                  19, 10
ledger, bills                               19, 08
paymentClaims                               19, 09
storage: backups, public                    19

--- Coverage map: code folders ---

appearance, design-system                   18
auth, shell                                 01
backup                                      15
billing                                     08, 09, 10
customer                                    07, 09, 10, 11
customers                                   03, 04, 14
dashboard                                   12
join                                        04
offers                                      11
owner                                       05
pay                                         09
settings                                    12, 13, 14
setup                                       02
staff                                       04, 06
today                                       05, 06
components/app (shared parts)               18, and the file of each screen
lib, i18n                                   01, 04, 16, 17, 18
shared/src                                  the file of each feature
functions/src (switched off)                04
.github/workflows, firebase.json            21

--- Coverage map: docs/LATER.md items (item: file) ---

1: 22     2: 22     3: 22     4: 22     5: 22     6: 22     7: 22     8: 22
8b: 22    9: 22     10: 02    11: 22    12: 12    13: 17    14: 11    15: 22
10b: 22   16: 22    17: 22    18: 22    19: 22    20: 21    21: 22    22: 22
23: 22    24: 13    25: 04    25b: 22   26: 22    27: 22    28: 22    29: 22
30: 22    31: 22    32: 22    33: 22    34: 22    35: 22    36: 22    37: 22
38: 22    39: 22    40: 22    41: 22    43: 22    44: 22    45: 22    46: 22
47: 22    48: 22    42: 22
