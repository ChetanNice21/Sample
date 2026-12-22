import { describe, expect, it } from "vitest";
import i18n, { setLanguage } from "./index";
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
});
