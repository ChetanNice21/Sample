import { lazy } from "react";
import { createBrowserRouter, Navigate } from "react-router";

const DesignSystemPage = lazy(() => import("@/features/design-system/DesignSystemPage"));

export const router = createBrowserRouter([
  { path: "/design-system", element: <DesignSystemPage /> },
  { path: "*", element: <Navigate to="/design-system" replace /> },
]);
