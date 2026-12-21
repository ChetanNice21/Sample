# DoorDelee

Recurring-delivery tracker (milk, newspaper, ghee, etc.). Installable PWA and responsive web app.
Product spec: docs/PRODUCT_BRIEF.md. Visual design: design/ (PNG = source of truth for looks).

## Stack (fixed, do not add other UI libraries)
Vite + React + TypeScript, Tailwind CSS, shadcn/ui (Base UI option), Motion, Lucide icons,
Recharts, TanStack Table, Sonner, Vaul, react-hook-form + zod, date-fns, vite-plugin-pwa.
Backend: Firebase (Auth with Google sign-in, Firestore with persistent offline cache,
Cloud Functions, FCM, Storage, Hosting). Use the Firebase Emulator Suite for local work.

## Rules
- Match the PNGs in design/png. The HTML in design/html is a visual reference only: never copy its markup.
- All colours, fonts, radius and spacing come from design tokens extracted from the DS board, defined once as CSS variables (light and dark).
- Screens use only wrappers in components/app (DeliveryCard, StatusChip, QuantityStepper, AmountText, BottomSheet...). shadcn files stay in components/ui.
- Logo, app name and tagline live in one place (assets/brand + config) because the logo will change later.
- Every vendor is a separate business: every record has businessId, security rules isolate vendors, and bills never mix vendors.
- Money uses a ledger (bills, payments, previous dues are separate entries). Never overwrite a balance.
- No payment gateway. UPI deep link on Android, QR + copy UPI ID elsewhere, customer taps "I have paid", owner confirms.
- Offline first: marking deliveries must work without network and sync later.
- Mobile 390 px and desktop 1440 px both required. Light and dark mode.
- Pin exact dependency versions. Commit after each working feature with a clear message.
- Never commit secrets. Firebase config goes in .env (listed in .gitignore).
- Ask before changing any behaviour in the brief. If design and brief disagree, design wins for looks and the brief wins for behaviour; list every conflict for me.

## Token efficiency (always)
- Read docs/TOKENS.md and docs/DESIGN_INDEX.md (once they exist), not the whole design folder. Open a PNG only for the screen being built; never read design/html whole.
- One build step per session. Keep replies to five lines or less. Run lint, type checks and tests quietly (failures only).
- Screenshot only touched screens, at most two fix rounds, then list what is still off.
- Use subagents (Sonnet or Haiku) for bulk reading or searching; keep decisions and code in the main session.

## Design notes
- design/png and design/html hold exported artboards (about 70): mobile 390 px, desktop 1440 px.
- Key boards: DS (design system, light and dark), TD_m / TD_m_dk / TD_d / TD_d_dk (Today, restyled), LogoD / LogoM (logo).
- Only Today is restyled with the new design system so far. Apply the design system to all other screens.

## Session start
- At the start of every session, read docs/PROGRESS.md.
