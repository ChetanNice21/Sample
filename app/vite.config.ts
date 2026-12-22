import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { brand } from "./src/config/brand";

// Keeps <title> in step with config/brand.ts.
const brandHtml = (): Plugin => ({
  name: "dd-brand-html",
  transformIndexHtml: (html) => html.replaceAll("%BRAND_NAME%", brand.name),
});

export default defineConfig({
  envDir: "..",
  plugins: [
    react(),
    brandHtml(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      // Precache = shell + every screen's code (offline first, see src/sw.ts). Left to the runtime cache: Excel code (backup,
      // import, export), Hindi/Marathi text, Devanagari fonts, the design-system reference page. Manifest icons are added
      // by the plugin itself.
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,woff2,webmanifest}"],
        globIgnores: ["**/xlsx-*.js", "**/locales/*.js", "**/*devanagari*.woff2", "**/DesignSystemPage-*.js"],
      },
      devOptions: { enabled: false, type: "module" },
      manifest: {
        name: brand.name,
        short_name: brand.shortName,
        description: brand.description,
        theme_color: brand.themeColor,
        background_color: brand.backgroundColor,
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        lang: "en-IN",
        icons: [
          { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/brand/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      // Hindi and Marathi text files get their own folder so the service worker can cache them at run time (not precache).
      output: {
        chunkFileNames: (c) => (c.facadeModuleId?.includes("/locales/") ? "assets/locales/[name]-[hash].js" : "assets/[name]-[hash].js"),
        // Performance (docs/PERFORMANCE.md): React, the router and i18next change rarely, so they get their own chunk that
        // stays cached across releases. Firebase Auth and Firestore are loaded on demand (lib/auth.tsx); naming them keeps
        // the build report readable and stops them from merging into a screen's chunk.
        codeSplitting: {
          // Only the named packages: pulling in their dependencies too would let a group grab shared code (tslib,
          // @firebase/util) and make unrelated screens download Firestore.
          includeDependenciesRecursively: false,
          groups: [
            { name: "react-vendor", test: /node_modules[\\/](react|react-dom|scheduler|react-router|i18next|react-i18next)[\\/]/ },
            { name: "firestore", test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore|@firebase[\\/]webchannel-wrapper|re2js)[\\/]/ },
            { name: "firebase-auth", test: /node_modules[\\/](@firebase[\\/](auth|app|util|component|logger)|firebase[\\/](app|auth))[\\/]/ },
          ],
        },
      },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173 },
});
