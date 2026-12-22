import { lazy as reactLazy, Suspense, useState, type ComponentType } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { RequireAuth } from "@/components/app/RequireAuth";
import { AppearanceSync } from "@/components/app/AppearanceSync";
import { LanguageSync } from "@/components/app/LanguageSync";
import { AuthProvider } from "@/lib/auth";
import { wasSignedIn } from "@/lib/auth-hint";
import { needsEmailVerification } from "@/lib/email-auth";
import { homePath } from "@/lib/home-path";
import { useAuth } from "@/lib/auth-context";
import { isReloadingForStaleChunk, tryStaleReload } from "@/lib/stale-chunk";
import { loadEnglish } from "./i18n";

/**
 * A screen renders once its code and the screens' English text (one shared chunk, fetched in parallel) are both here.
 * If its code is gone because a new release replaced it while this tab was open, the page reloads once into the new
 * release (lib/stale-chunk.ts) and keeps its blank fallback meanwhile.
 */
const lazy = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>, english = true) =>
  reactLazy(async (): Promise<{ default: ComponentType<P> }> => {
    try {
      const [m] = await Promise.all([load(), english ? loadEnglish() : undefined]);
      if (m) return m; // undefined when the reload below already started from Vite's preload error event
    } catch (e) {
      if (!tryStaleReload()) throw e;
    }
    if (isReloadingForStaleChunk()) return new Promise(() => {});
    throw new Error("Screen code did not load");
  });

const DesignSystemPage = lazy(() => import("@/features/design-system/DesignSystemPage"));
// Welcome uses only the bundled namespaces (auth, common, shared): it does not wait for the rest of the English text.
const loadWelcome = () => import("@/features/auth/WelcomePage");
const WelcomePage = lazy(loadWelcome, false);
// "/" on a device that was not signed in will almost surely show Welcome: fetch it while Auth restores the session.
if (!wasSignedIn && typeof location !== "undefined" && location.pathname === "/") void loadWelcome();
const JoinPage = lazy(() => import("@/features/join/JoinPage"));
const SwitchPage = lazy(() => import("@/features/shell/SwitchPage"));
const TodayPage = lazy(() => import("@/features/today/TodayPage"));
const HelpersPage = lazy(() => import("@/features/staff/HelpersPage"));
const RouteTakeoverPage = lazy(() => import("@/features/staff/RouteTakeoverPage"));
const HistoryPage = lazy(() => import("@/features/today/HistoryPage"));
const StaffTodayPage = lazy(() => import("@/features/today/StaffTodayPage"));
const SetupPage = lazy(() => import("@/features/setup/SetupPage"));
const OwnerLayout = lazy(() => import("@/features/owner/OwnerLayout"));
const BillingPage = lazy(() => import("@/features/billing/BillingPage"));
const BulkSendPage = lazy(() => import("@/features/billing/BulkSendPage"));
const BillPage = lazy(() => import("@/features/billing/BillPage"));
const DashboardPage = lazy(() => import("@/features/dashboard/DashboardPage"));
const CustomersPage = lazy(() => import("@/features/customers/CustomersPage"));
const CustomerImportPage = lazy(() => import("@/features/customers/ImportPage"));
const ExportPage = lazy(() => import("@/features/settings/ExportPage"));
const CustomerFormPage = lazy(() => import("@/features/customers/CustomerFormPage"));
const CustomerLayout = lazy(() => import("@/features/customer/CustomerLayout"));
const CustomerHomePage = lazy(() => import("@/features/customer/HomePage"));
const CustomerCalendarPage = lazy(() => import("@/features/customer/CalendarPage"));
const CustomerPausePage = lazy(() => import("@/features/customer/PausePage"));
const CustomerProfilePage = lazy(() => import("@/features/customer/ProfilePage"));
const CustomerBillsPage = lazy(() => import("@/features/customer/BillsPage"));
const CustomerPayPage = lazy(() => import("@/features/customer/PayPage"));
const ClaimPage = lazy(() => import("@/features/billing/ClaimPage"));
const PublicPayPage = lazy(() => import("@/features/pay/PublicPayPage"));
const CustomerDetailPage = lazy(() => import("@/features/customers/CustomerDetailPage"));
const PaymentPage = lazy(() => import("@/features/billing/PaymentPage"));
const AppearancePage = lazy(() => import("@/features/appearance/AppearancePage"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));
const RatesPage = lazy(() => import("@/features/settings/RatesPage"));
const HolidaysPage = lazy(() => import("@/features/settings/HolidaysPage"));
const ProfitPage = lazy(() => import("@/features/settings/ProfitPage"));
const BackupPage = lazy(() => import("@/features/backup/BackupPage"));
const ComplaintsPage = lazy(() => import("@/features/billing/ComplaintsPage"));
const OwnerOffersPage = lazy(() => import("@/features/offers/OffersPage"));
const OwnerOfferFormPage = lazy(() => import("@/features/offers/OfferFormPage"));
const OwnerOfferDetailPage = lazy(() => import("@/features/offers/OfferDetailPage"));
const CustomerOffersPage = lazy(() => import("@/features/customer/OffersPage"));
const CustomerOfferPage = lazy(() => import("@/features/customer/OfferPage"));
const CustomerNotificationsPage = lazy(() => import("@/features/customer/NotificationsPage"));
const CustomerOrderPage = lazy(() => import("@/features/customer/OrderPage"));
const CustomerNotReceivedPage = lazy(() => import("@/features/customer/NotReceivedPage"));

const VerifyEmailPage = lazy(() => import("@/features/auth/VerifyEmailPage"));

/** UI gate: an unverified email + password user sees only "Check your email". The rules enforce nothing here yet. */
function EmailGate() {
  const { user } = useAuth();
  const [, refresh] = useState(0);
  if (needsEmailVerification(user)) return <VerifyEmailPage onVerified={() => refresh((n) => n + 1)} />;
  return <Outlet />;
}

function Root() {
  return (
    <AuthProvider>
      <LanguageSync />
      <AppearanceSync />
      <Suspense fallback={null}>
        <EmailGate />
      </Suspense>
    </AuthProvider>
  );
}

function Home() {
  const { user, ready, profile, memberships, links } = useAuth();
  if (user === undefined || (user && !ready)) return null;
  return <Navigate to={user ? homePath(profile?.lastRole ?? null, memberships, links, profile?.lastBusinessId) : "/welcome"} replace />;
}

const authed = (el: React.ReactNode) => <RequireAuth>{el}</RequireAuth>;

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { index: true, element: <Home /> },
      { path: "/welcome", element: <WelcomePage /> },
      { path: "/join", element: <JoinPage /> },
      // "Pay now" link from a WhatsApp bill: no sign-in, no Firestore read.
      { path: "/pay", element: <PublicPayPage /> },
      { path: "/join/:code", element: <JoinPage /> },
      { path: "/switch", element: authed(<SwitchPage />) },
      { path: "/appearance", element: authed(<AppearancePage />) },
      { path: "/o/setup", element: authed(<SetupPage />) },
      { path: "/o/:bid/setup", element: authed(<SetupPage />) },
      { path: "/o/:bid/setup/:step", element: authed(<SetupPage />) },
      {
        path: "/o/:bid",
        element: authed(<OwnerLayout />),
        children: [
          { index: true, element: <Navigate to="today" replace /> },
          { path: "today", element: <TodayPage /> },
          { path: "customers", element: <CustomersPage /> },
          { path: "customers/new", element: <CustomerFormPage /> },
          { path: "customers/import", element: <CustomerImportPage /> },
          { path: "customers/:id", element: <CustomerDetailPage /> },
          { path: "customers/:id/edit", element: <CustomerFormPage /> },
          { path: "customers/:id/bill", element: <BillPage /> },
          { path: "customers/:id/pay", element: <PaymentPage /> },
          { path: "claims/:claimId", element: <ClaimPage /> },
          { path: "billing", element: <BillingPage /> },
          { path: "billing/send", element: <BulkSendPage /> },
          { path: "dashboard", element: <DashboardPage /> },
          { path: "settings", element: <SettingsPage /> },
          { path: "settings/rates", element: <RatesPage /> },
          { path: "settings/holidays", element: <HolidaysPage /> },
          { path: "settings/profit", element: <ProfitPage /> },
          { path: "settings/export", element: <ExportPage /> },
          { path: "settings/backup", element: <BackupPage /> },
          { path: "settings/helpers", element: <HelpersPage /> },
          { path: "route/:uid", element: <RouteTakeoverPage /> },
          { path: "history", element: <HistoryPage /> },
          { path: "complaints", element: <ComplaintsPage /> },
          { path: "offers", element: <OwnerOffersPage /> },
          { path: "offers/new", element: <OwnerOfferFormPage /> },
          { path: "offers/:id", element: <OwnerOfferDetailPage /> },
          { path: "*", element: <Navigate to="today" replace /> },
        ],
      },
      { path: "/s/:bid/*", element: authed(<StaffTodayPage />) },
      {
        path: "/c",
        element: authed(<CustomerLayout />),
        children: [
          { index: true, element: <Navigate to="home" replace /> },
          { path: "home", element: <CustomerHomePage /> },
          { path: "calendar", element: <CustomerCalendarPage /> },
          { path: "pause", element: <CustomerPausePage /> },
          { path: "order", element: <CustomerOrderPage /> },
          { path: "not-received", element: <CustomerNotReceivedPage /> },
          { path: "bills", element: <CustomerBillsPage /> },
          { path: "pay", element: <CustomerPayPage /> },
          { path: "offers", element: <CustomerOffersPage /> },
          { path: "offers/:id", element: <CustomerOfferPage /> },
          { path: "notifications", element: <CustomerNotificationsPage /> },
          { path: "profile", element: <CustomerProfilePage /> },
          { path: "*", element: <Navigate to="home" replace /> },
        ],
      },
      { path: "/design-system", element: <DesignSystemPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
