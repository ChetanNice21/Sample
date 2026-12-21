# DoorDelee: Product Brief

Modern, mobile-first Progressive Web App (PWA) plus responsive desktop web app for tracking recurring home deliveries such as milk, ghee, curd, newspapers and water cans. Fully generic: any small delivery business sets it up with its own items, rates and areas. Users are vendors and households in India, often non-technical, working early in the morning with poor network. The UI must be very simple, with large buttons, and must work offline.

App name: **DoorDelee** (Door + Daily + Delivery). The logo is a placeholder and will change later, so it must live in one swappable place.

## 1. Core principle: every vendor is a separate business

- Each vendor (owner) is an independent business with completely separate data: items, rates, customers, deliveries, bills, payments and dues.
- Data is never mixed between vendors. A milk vendor's bill contains only that vendor's items; a newspaper vendor sends their own bill. Payment goes only to that vendor's own UPI ID.
- A vendor can never see another vendor's customers, deliveries or earnings, even when both serve the same flat.
- One vendor can sell several items (milk, curd, ghee); those appear together on that vendor's bill.

## 2. Roles

| Role | Who | Can do |
|---|---|---|
| Owner | Vendor | Setup, items and rates, customers, dashboard, billing, payments, backup, offers; can also deliver |
| Delivery staff (optional) | Helpers | See only their assigned route; mark Delivered or Not delivered (with reason); undo own last action. No rates, earnings, bills, dues, or customer editing |
| Customer | Household | Set tomorrow's quantity, skip or pause, view deliveries, bills and dues per vendor, pay via UPI |

- One person can be an owner and also a customer of other vendors.
- A customer can link several vendors; each relationship stays fully separate.
- Customers without a smartphone or login are fully supported: the owner manages them and sends bills on WhatsApp.
- Each delivery record stores who marked it and when.

## 3. Login

- One-tap Sign in with Google as the main method; phone OTP as fallback.
- First login: choose "I deliver" (Owner) or "I receive deliveries" (Customer).
- Customers join a vendor via invite link or 6-digit join code, or are linked automatically if the owner already added their phone number. Staff join via a separate staff invite link.
- Users stay signed in; there is a clear "Switch role / business" option.

## 4. Owner first-time setup wizard

Step-by-step with a progress bar. Every step can be skipped and edited later in Settings. Offer "Try with sample data".

1. **Business profile:** business name, owner name, phone, WhatsApp number, UPI ID (use a free business UPI ID or merchant QR, not a personal one), language, currency (₹).
2. **Items and rates:**
   - Templates (Milk Cow, Milk Buffalo, Curd, Ghee, Paneer, Newspaper, Magazine, Water Can) or custom items. Each owner adds only the items they sell.
   - Units: L, ml, kg, g, piece, copy, plus **custom units** via "+ Add custom unit" (packet, bottle, bundle, dozen, can...).
   - Pack sizes with a rate each (Milk 500 ml = ₹40, 1 L = ₹78; Ghee 500 g = ₹350).
   - Day-specific rates (Newspaper ₹6 weekdays, ₹10 Sundays).
   - Mark each item Recurring (daily subscription) or On-demand.
3. **Where do you deliver:**
   - No default values. No pre-filled wings.
   - Each society shows only a "+ Add wing / building" button; wings are free-text names (A, Tower 1, Rose Building). A society can have no wings.
   - No flat range fields and no skip numbers. Flats are created when adding customers.
   - Independent houses, row houses and plots use a house or plot number plus address or landmark.
   - Set the delivery route order of societies (drag to reorder).
4. **Delivery settings:** delivery days, time window, cutoff time for customer changes (for example 9 PM the night before), shifts (morning and evening).
5. **Customers:** add manually, import from contacts or CSV/Excel, or share the invite link.
6. **Delivery staff (optional):** invite helpers, assign societies or routes.
7. **Review and finish.**

### Add customer

- Fields: name, phone, society (dropdown), wing/building (dropdown listing only wings configured for the selected society; hidden if none), flat number (free-text box), default items and quantities, schedule (daily, alternate days, weekdays, Sundays only), opening dues.
- For a house or plot: house/plot number and address or landmark instead of wing and flat.
- Warn if the same society + wing + flat already exists.

## 5. Today's deliveries (owner and staff)

- **Morning loading summary** at the top: total quantity of each of this vendor's items needed today, after customer changes and skips.
- Grouped by society in route order, as collapsible sections, with progress per society (12/20 delivered).
- Each flat or plot card shows location number, customer name, items and quantities, and highlights changes from the usual order.
- Tap a card to mark delivered: it turns green, a tick appears, and it moves to the bottom. Undo for a few seconds and from the card.
- Long press or menu: partial delivery (change quantity), Not delivered with reason (door locked, customer said no, out of stock, other), add an extra item.
- "Mark all in this society delivered" with confirmation.
- Skipped or paused customers are in a collapsed "Skipped today" section.
- Item filter for vendors selling several items.
- Works fully offline; changes sync automatically with a visible sync indicator ("3 changes waiting to sync").
- Owner can deliver any route, or take over a staff member's route for the day.

## 6. Customer app

Each linked vendor is a separate tab or card with its own order, calendar, bill, dues and Pay button. An optional "All vendors" summary shows today's status only plus each vendor's month-to-date amount, never a combined bill or payment.

Inside each vendor:

- Today's order and status (Delivered at time, Pending, Not delivered with reason).
- Tomorrow's order: +/- steppers, or skip tomorrow. Allowed until that vendor's cutoff (enforced on the server). After the cutoff, show "Contact vendor" with call and WhatsApp buttons.
- Pause delivery for a date range, with automatic resume. "Pause all vendors" creates a separate pause for each vendor.
- Change the regular plan from a date.
- One-time order for on-demand items.
- Calendar view, colour-coded.
- "Not received?" button on a day, flagged to that vendor.
- Bill: running total this month, past months, payments, outstanding balance.
- Offers banners and a Notifications list.

## 7. Payments: UPI only, no gateway

- No payment gateway. Money goes directly to the owner's UPI ID.
- **Android:** "Pay now" opens a UPI intent link (`upi://pay?pa=<UPI ID>&pn=<Business>&am=<amount>&cu=INR&tn=<Bill month>`) so the phone's UPI app chooser appears.
- **iPhone and desktop:** show the UPI QR code with the amount and a "Copy UPI ID" button.
- After paying, the customer taps "I have paid" (optional UTR and amount). The owner gets a "Payment claimed" alert and confirms it; only then is the payment recorded and dues reduced.
- Owner can also record cash or UPI payments directly.

## 8. Dues and billing

- The owner can manually add previous dues for a customer: amount, month (or "Before using DoorDelee"), optional note, at adding time or any time later.
- Unpaid amounts carry forward. Each bill shows current month's charges, previous unpaid dues listed month by month, and Total payable = all previous unpaid dues + current month.
- Payments apply to the oldest dues first. Partial payments are supported.
- The WhatsApp message, PDF bill and customer bill screen all show the cumulative breakdown.
- Money uses a **ledger**: bills, payments, previous dues and adjustments are separate permanent entries; the outstanding amount is calculated from them. Never overwrite a balance.
- Bill for a vendor = sum of (delivered quantity × rate valid on that date) per item, plus one-time orders, plus previous dues, minus payments. Skipped and not-delivered days are not charged. Round only the bill total to the nearest rupee.
- Rate changes take effect from a chosen date; past bills keep old rates, and mid-month changes show both rates.
- Holidays and pauses within a month show as skipped days.

### WhatsApp bill (per vendor, wa.me link, no Business API)

```
Sharma Dairy: Bill for December 2026
Customer: Mr. Patil, Green Valley, A-302

Milk (1 L) x 29 days = 29 L @ Rs 78 = Rs 2,262
Extra: Ghee 500 g x 1 = Rs 350
Skipped: 2 days (14, 15 Dec)

Previous dues: Nov Rs 1,200
Total payable: Rs 3,812

Pay via UPI: sharmadairy@upi
Thank you
```

Also: download bill as PDF with UPI QR; bulk send to all customers one by one, marking each "Bill sent"; payment status per customer (Paid, Pending, Partial).

## 9. Owner dashboard and customers menu

- Today: delivered, pending, skipped; quantity per item; earned today.
- Week and month: quantity and earnings per item and total, trend charts, society-wise breakdown.
- Collections: total billed, collected, outstanding, customers with dues sorted by amount, "Due for 2+ months" filter.
- Alerts: "Not received" complaints, customers who changed tomorrow's order, payment claims, join requests.
- Optional purchase cost per item for estimated profit.
- Customers menu: cards with search and filters (society, item, dues, paused); actions: call, edit, pause, change plan, calendar, record payment, WhatsApp bill.

## 10. Cloud sync, backup and restore

- All data is synced to the cloud in real time; logging in on a new device restores everything.
- Automatic daily backup each night; keep the last 30 daily backups plus one per month for 12 months. Manual "Backup now".
- Restore: list of backups with date and summary, preview, clear warning with typed confirmation, and an automatic safety backup of current data just before restoring.
- Download a backup file (Excel plus JSON) and restore from an uploaded file.
- "Last backup" status in Settings with a warning if older than 2 days.

## 11. Offers and announcements (owner to customers)

- Create a post: title, message, optional image, optional linked item (Chhas, sweets, paneer), offer text, valid-till date.
- Audience: all customers, selected societies or selected customers (own customers only). Send now or schedule.
- Customers get a push notification; tapping it opens the offer banner or detail in the app.
- Banner carousel on the vendor home, Notifications list with read and unread, "Order" button that creates a one-time order for a chosen date, expired offers disappear.
- Customers can mute promotional notifications but still get delivery and bill ones.
- Owner sees how many saw the offer and how many ordered.

## 12. Notifications

- Customer (per vendor): delivery done, cutoff reminder, bill ready, payment confirmed, item out of stock, offers.
- Owner: tomorrow's order changes (once at cutoff), "Not received" complaints, payment claims, join requests.
- Web push. On iPhone, push works only after Add to Home Screen (iOS 16.4+); show a gentle prompt.

## 13. Settings (owner)

Edit everything from the wizard; rate history; holidays and no-delivery days (all customers or one item); out of stock; data export to Excel/CSV; backup and restore; languages (English, Hindi, Marathi first, easy to add more).

## 14. UX and design

- Mobile-first, one-hand use, large tap targets (48 px or more), minimal typing.
- Owner bottom navigation: Today, Dashboard, Customers, Settings. Customer: Home, Calendar, Bills, Profile with a vendor switcher.
- Status colours fixed and always paired with an icon: green delivered, grey pending, amber skipped or changed, red not delivered.
- Light and dark mode. Desktop: left sidebar, data tables, side detail panel, Ctrl/Cmd+K command bar.
- Breakpoints: phone under 768 px, tablet 768 to 1199 px, desktop 1200 px and up; desktop content capped around 1440 px.
- Visual source of truth: the PNGs in `design/png`.

## 15. Tech stack

- Frontend: React + Vite + TypeScript, Tailwind CSS, shadcn/ui (Base UI option), Motion, Lucide, Recharts, TanStack Table, Sonner, Vaul, react-hook-form + zod, date-fns, vite-plugin-pwa (Workbox).
- Backend: Firebase. Auth (Google, phone OTP), Firestore with persistent offline cache, Cloud Functions (nightly backup, cutoff summary, bill generation), FCM (push), Cloud Storage, Hosting. Firebase Emulator Suite for local work.
- Why Firestore: built-in offline writes that sync later, which matters for marking deliveries without signal. Offline caveats: first load needs internet; last write wins, so money entries are new records, never edits; the cutoff time is enforced by server rules; iPhone may clear stored data if the app is unused, so prefer the installed PWA.
- Data model: Business, Item, PackSize, Rate (effective-from), Society, Wing, Location (flat or plot), Customer, CustomerVendorLink, Subscription, DailyOrder, Delivery, Pause, Holiday, Bill, Payment, LedgerEntry, Staff, Offer, Notification, Backup, ChangeLog. Every record except the user profile carries `businessId`.
- Security rules scoped by business: owner sees their own data; staff only their route; customer only their own records with each vendor.
- Own the UI code: shadcn components in `components/ui`, thin app wrappers in `components/app`, theme tokens in one file, logo in one swappable place. Pin exact versions.

## 16. Build phases

- **Phase 1 (MVP):** Google login, setup wizard, items and rates, societies/wings/flats/plots, add customer, Today with tap to deliver and Not delivered, offline support, customer tomorrow change/skip, dashboard with quantity and earnings, customers menu with per-vendor WhatsApp bill.
- **Phase 2:** payments and dues, UPI link/QR and "I have paid" flow, PDF bills, pause ranges, schedules, day-specific rates, rate history, holidays, Not received flow, backup and restore, offers, push notifications.
- **Phase 3:** staff and routes polish, multiple vendors per customer with the All vendors summary, one-time orders, profit tracking, CSV import/export, regional languages.

## 17. Edge cases

- Changes after the cutoff are rejected for customers; the owner can always override.
- Editing a past delivery recalculates the bill and writes a change log (who, what, when).
- Dates and times use the vendor's timezone (IST by default).
- Vendor isolation applies to every calculation, bill, payment and due.
