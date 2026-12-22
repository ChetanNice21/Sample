// The one place for the app's name, tagline and brand colours.
// The logo artwork lives in src/assets/brand. Swap both when the real logo arrives,
// then run `npm run icons -w app` to regenerate the PWA icons and favicons.
export const brand = {
  name: "DoorDelee",
  /** Split for the two-tone wordmark: first part in text colour, second in primary. */
  wordmark: ["Door", "Delee"] as const,
  shortName: "DoorDelee",
  tagline: "Daily delivery, at your door",
  /** Tagline per language (AI-written hi and mr, see docs/TRANSLATION_REVIEW.md). */
  taglines: { en: "Daily delivery, at your door", hi: "रोज़ की डिलीवरी, आपके दरवाज़े पर", mr: "रोजची डिलिव्हरी, तुमच्या दारात" },
  description: "Track daily milk, newspaper and other doorstep deliveries, bills and dues.",
  themeColor: "#0F5E3E",
  backgroundColor: "#F6F1E7",
} as const;
