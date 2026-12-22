import { isLang, type Lang } from "@doordelee/shared";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

/**
 * Translations: one JSON file per namespace per language in src/locales/{en,hi,mr}/.
 * English is bundled (the fallback, and the source of the typed keys). Hindi and Marathi are separate chunks that
 * download only when that language is picked, then are cached by the service worker for offline use.
 * To add a language: add its folder, one entry in LANGS (shared/src/lang.ts) and one in `loaders` below.
 */
// The shell needs only these three English namespaces; the rest come with the first screen (loadEnglish).
const eager = import.meta.glob<{ default: Record<string, unknown> }>("../locales/en/{common,shared,auth}.json", { eager: true });
/** Every namespace (one JSON file each in locales/en); i18n.test.ts checks this list against the files. */
export const NAMESPACES = ["auth", "backup", "billing", "common", "customer", "customers", "dashboard", "join", "offers", "owner", "settings", "setup", "shared", "staff", "today"] as const;
const lazy = {
  hi: import.meta.glob<{ default: Record<string, unknown> }>("../locales/hi/*.json"),
  mr: import.meta.glob<{ default: Record<string, unknown> }>("../locales/mr/*.json"),
} as const;

const nsOf = (path: string) => path.split("/").pop()!.replace(".json", "");

export const STORAGE_KEY = "dd.lang";
const loaded = new Set<Lang>(["en"]);

const en = Object.fromEntries(Object.entries(eager).map(([path, m]) => [nsOf(path), m.default]));

/** The language to start in: the saved choice, else the phone's language if it is Hindi or Marathi, else English. */
export function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage blocked */
  }
  const nav = (typeof navigator !== "undefined" ? navigator.languages?.[0] ?? navigator.language : "") ?? "";
  const short = nav.slice(0, 2).toLowerCase();
  return short === "hi" || short === "mr" ? short : "en";
}

void i18n.use(initReactI18next).init({
  lng: "en",
  resources: { en },
  fallbackLng: "en",
  defaultNS: "common",
  ns: [...NAMESPACES],
  interpolation: { escapeValue: false },
  returnNull: false,
  react: { useSuspense: false },
});

let english: Promise<void> | null = null;
/** The rest of the English text (one cached chunk). Every screen waits for it (routes.tsx), and so does any language switch (English is the fallback). */
export function loadEnglish(): Promise<void> {
  english ??= import("./en-rest")
    .then(({ default: files }) => {
      for (const [path, m] of Object.entries(files)) i18n.addResourceBundle("en", nsOf(path), m.default, true, true);
    })
    .catch((e: unknown) => {
      english = null; // retry on the next screen
      throw e;
    });
  return english;
}

async function loadLang(lang: Lang) {
  if (loaded.has(lang) || lang === "en") return;
  const files = lazy[lang];
  await Promise.all(
    Object.entries(files).map(async ([path, load]) => {
      i18n.addResourceBundle(lang, nsOf(path), (await load()).default, true, true);
    }),
  );
  loaded.add(lang);
}

/** Switches the whole app (text, dates, document language and the saved choice). Safe to call offline for a cached language. */
export async function setLanguage(lang: Lang, save = true): Promise<void> {
  const { loadDateLocale } = await import("./date");
  try {
    await Promise.all([loadEnglish(), loadLang(lang), loadDateLocale(lang)]);
  } catch {
    lang = "en"; // not cached and offline: stay in English rather than show keys
  }
  await i18n.changeLanguage(lang);
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  if (save) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* storage blocked */
    }
  }
}

export const currentLang = (): Lang => (isLang(i18n.language) ? i18n.language : "en");

export default i18n;
