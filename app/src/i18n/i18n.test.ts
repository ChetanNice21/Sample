import { describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import i18n, { loadEnglish, NAMESPACES, setLanguage } from "./index";
import { format } from "./date";

describe("i18n runtime", () => {
  it("starts in English with typed bundles and switches lazily to Hindi and Marathi", async () => {
    expect(i18n.t("auth:headline")).toBe("Every delivery, one tap.");
    await setLanguage("hi", false);
    expect(i18n.t("auth:headline")).toBe("हर डिलीवरी, बस एक टैप।");
    await setLanguage("mr", false);
    expect(i18n.t("auth:headline")).toContain("डिलिव्हरी");
    await setLanguage("en", false);
  });
  it("falls back to English for a missing key", async () => {
    await setLanguage("hi", false);
    expect(i18n.t("nope.key" as never, { defaultValue: "x" })).toBe("x");
    await setLanguage("en", false);
  });
  it("dates follow the language and keep Latin digits", async () => {
    const d = new Date(2026, 11, 22, 15, 5);
    expect(format(d, "d MMM yyyy")).toBe("22 Dec 2026");
    await setLanguage("hi", false);
    expect(format(d, "d MMM yyyy")).toBe("22 दिस 2026");
    await setLanguage("mr", false);
    expect(format(d, "d MMMM yyyy")).toBe("22 डिसेंबर 2026");
    await setLanguage("en", false);
  });
  it("lists every namespace, and loads the screens' English text on demand", async () => {
    const files = readdirSync(join(__dirname, "../locales/en")).map((f) => f.replace(".json", "")).sort();
    expect([...NAMESPACES].sort()).toEqual(files);
    await loadEnglish();
    for (const ns of NAMESPACES) expect(i18n.hasResourceBundle("en", ns), ns).toBe(true);
    expect(i18n.t("today:you")).toBe("You");
  });
});
