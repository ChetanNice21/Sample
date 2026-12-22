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
      injectManifest: { globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest}"], globIgnores: ["**/xlsx-*.js", "**/locales/*.js", "**/*devanagari*.woff2"] }, // Excel is only for backups, which need a connection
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
      output: { chunkFileNames: (c) => (c.facadeModuleId?.includes("/locales/") ? "assets/locales/[name]-[hash].js" : "assets/[name]-[hash].js") },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173 },
});
