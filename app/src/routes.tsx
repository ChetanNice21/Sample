import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { Placeholder } from "@/components/app/Placeholder";
import { RequireAuth } from "@/components/app/RequireAuth";
import { AuthProvider } from "@/lib/auth";
import { homePath } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";

const DesignSystemPage = lazy(() => import("@/features/design-system/DesignSystemPage"));
const WelcomePage = lazy(() => import("@/features/auth/WelcomePage"));
const JoinPage = lazy(() => import("@/features/join/JoinPage"));
const SwitchPage = lazy(() => import("@/features/shell/SwitchPage"));
const SetupPage = lazy(() => import("@/features/setup/SetupPage"));
const OwnerPlaceholder = lazy(() => import("@/features/setup/OwnerPlaceholder"));

function Root() {
  return (
    <AuthProvider>
      <Suspense fallback={null}>
        <Outlet />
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
      { path: "/join/:code", element: <JoinPage /> },
      { path: "/switch", element: authed(<SwitchPage />) },
      { path: "/o/setup", element: authed(<SetupPage />) },
      { path: "/o/:bid/setup", element: authed(<SetupPage />) },
      { path: "/o/:bid/setup/:step", element: authed(<SetupPage />) },
      { path: "/o/:bid/*", element: authed(<OwnerPlaceholder />) },
      { path: "/s/:bid/*", element: authed(<Placeholder title="Your route" body="The staff route arrives in Step 5." />) },
      { path: "/c/*", element: authed(<Placeholder title="My deliveries" body="The customer app arrives in Step 6." />) },
      { path: "/design-system", element: <DesignSystemPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
