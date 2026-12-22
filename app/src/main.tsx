import "./index.css";
import { initialLang, setLanguage } from "./i18n";
import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { Toaster } from "@/components/ui/sonner";
import { setupPwa } from "@/lib/pwa";
import { router } from "./routes";

void setLanguage(initialLang(), false).finally(() =>
  createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={null}>
      <RouterProvider router={router} />
    </Suspense>
    <Toaster />
  </StrictMode>,
  ),
);
setupPwa();
