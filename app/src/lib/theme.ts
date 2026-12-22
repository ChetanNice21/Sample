import { useCallback, useSyncExternalStore } from "react";

/** Colour theme ids (docs/TOKENS.md). The colours live only in styles/theme.css; this file holds ids and storage. */
export const THEMES = ["indigo", "ocean", "violet", "rose", "amber", "slate", "green"] as const;
export type ThemeId = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeId = "indigo";
export type Mode = "light" | "dark" | "system";
export type Appearance = { theme: ThemeId; mode: Mode };

/** Kept in step with the inline script in index.html. */
const KEY_THEME = "dd-color-theme";
const KEY_MODE = "dd-theme";
const listeners = new Set<() => void>();
const root = () => document.documentElement;

export const isThemeId = (v: unknown): v is ThemeId => typeof v === "string" && (THEMES as readonly string[]).includes(v);
export const isMode = (v: unknown): v is Mode => v === "light" || v === "dark" || v === "system";

export function storedAppearance(): Appearance {
  const t = localStorage.getItem(KEY_THEME);
  const m = localStorage.getItem(KEY_MODE);
  return { theme: isThemeId(t) ? t : DEFAULT_THEME, mode: isMode(m) ? m : "system" };
}

const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
const isDark = (mode: Mode) => (mode === "system" ? systemDark() : mode === "dark");

/** Puts the theme on <html> and updates the browser's theme-color from the theme's own page colour token. */
export function applyAppearance({ theme, mode }: Appearance) {
  const el = root();
  el.dataset.theme = theme;
  el.classList.toggle("dark", isDark(mode));
  const bg = getComputedStyle(el).getPropertyValue("--dd-bg").trim();
  if (bg) {
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = bg;
    document.head.appendChild(meta);
  }
}

/** Saves locally and applies at once. The caller also saves to the user's profile (lib/user-appearance.ts). */
export function setAppearance(next: Partial<Appearance>) {
  const a = { ...storedAppearance(), ...next };
  localStorage.setItem(KEY_THEME, a.theme);
  localStorage.setItem(KEY_MODE, a.mode);
  applyAppearance(a);
  listeners.forEach((l) => l());
}

/** Follow the OS light/dark switch while the mode is "system". */
export function watchSystemMode() {
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const on = () => {
    const a = storedAppearance();
    if (a.mode === "system") {
      applyAppearance(a);
      listeners.forEach((l) => l());
    }
  };
  mq.addEventListener("change", on);
  return () => mq.removeEventListener("change", on);
}

let snapshot = "";
function current(): string {
  const a = storedAppearance();
  const s = `${a.theme}|${a.mode}|${root().classList.contains("dark") ? "d" : "l"}`;
  if (s !== snapshot) snapshot = s;
  return snapshot;
}

export function useAppearance() {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    current,
    () => `${DEFAULT_THEME}|system|l`,
  );
  const [theme, mode, d] = s.split("|") as [ThemeId, Mode, "d" | "l"];
  return { theme, mode, resolved: (d === "d" ? "dark" : "light") as "light" | "dark", setAppearance };
}

/** Resolved light/dark, used by the design-system page and toasts. */
export function useTheme() {
  const { resolved } = useAppearance();
  const toggle = useCallback(() => setAppearance({ mode: root().classList.contains("dark") ? "light" : "dark" }), []);
  return { theme: resolved, toggle };
}
