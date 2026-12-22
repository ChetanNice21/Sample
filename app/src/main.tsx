import "./index.css";
import { initialLang, setLanguage } from "./i18n";
import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { Toaster } from "@/components/ui/sonner";
import { setupPwa } from "@/lib/pwa";
import { router } from "./routes";

// English is bundled and needs no date locale, so it renders at once; Hindi or Marathi first load their text (cached offline).
const lang = initialLang();
if (lang === "en") document.documentElement.lang = "en";
void (lang === "en" ? Promise.resolve() : setLanguage(lang, false)).finally(() =>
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
