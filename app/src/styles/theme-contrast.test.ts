import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * WCAG contrast for every colour theme, light and dark (styles/theme.css is the only source of the values).
 * Text pairs need 4.5:1; input/button edges, focus rings, chart colours and non-text marks need 3:1.
 */
const css = readFileSync(join(__dirname, "theme.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const THEMES = ["indigo", "ocean", "violet", "rose", "amber", "slate", "green"];

type Vars = Record<string, string>;
function parse(selector: string): Vars {
  const esc = selector.replace(/[.[\]"=]/g, "\\$&");
  const m = css.match(new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`no block for ${selector}`);
  return Object.fromEntries([...m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((x) => [x[1]!, x[2]!.trim()]));
}
const shared = { light: parse(":root, .light"), dark: parse(".dark") };
function tokens(theme: string, mode: "light" | "dark"): Vars {
  const own = parse(mode === "light" ? `[data-theme="${theme}"]` : `.dark[data-theme="${theme}"], .dark [data-theme="${theme}"]`);
  // Same cascade as the browser: :root first, then .dark, then the theme block.
  return { ...shared.light, ...(mode === "dark" ? shared.dark : {}), ...own };
}
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// [foreground, background, minimum ratio]
const TEXT: [string, string][] = [
  ["dd-text", "dd-bg"], ["dd-text", "dd-surface"], ["dd-text", "dd-surface2"], ["dd-text", "dd-primary-soft"],
  ["dd-muted", "dd-bg"], ["dd-muted", "dd-surface"], ["dd-muted", "dd-surface2"], ["dd-muted", "dd-primary-soft"],
  ["dd-on-primary", "dd-primary"], ["dd-primary", "dd-bg"], ["dd-primary", "dd-surface"], ["dd-primary", "dd-surface2"], ["dd-primary", "dd-primary-soft"],
  ["dd-on-hero", "dd-hero"], ["dd-hero-muted", "dd-hero"], ["dd-on-accent", "dd-accent"],
  ["dd-success", "dd-success-bg"], ["dd-warn", "dd-warn-bg"], ["dd-danger", "dd-danger-bg"], ["dd-pending", "dd-pending-bg"],
  ["dd-on-danger", "dd-danger-solid"], ["dd-on-banner", "dd-banner"],
  ["dd-success", "dd-surface"], ["dd-danger", "dd-surface"], ["dd-warn", "dd-surface"], ["dd-pending", "dd-surface"],
];
const NON_TEXT: [string, string][] = [
  ["dd-input-border", "dd-surface"], ["dd-input-border", "dd-bg"], ["dd-input-border", "dd-surface2"],
  ["dd-ring", "dd-bg"], ["dd-ring", "dd-surface"], ["dd-ring", "dd-surface2"],
  ["dd-primary", "dd-bg"], ["dd-primary", "dd-surface"],
  ...[1, 2, 3, 4, 5].map((n): [string, string] => [`dd-chart-${n}`, "dd-surface"]),
];

for (const mode of ["light", "dark"] as const) {
  for (const theme of THEMES) {
    describe(`${theme} ${mode}`, () => {
      const v = tokens(theme, mode);
      const get = (k: string) => {
        const val = v[k];
        if (!val || !/^#[0-9a-fA-F]{6}$/.test(val)) throw new Error(`${theme}/${mode}: ${k} is "${val}", expected a #rrggbb value`);
        return val;
      };
      it.each(TEXT)("text %s on %s is at least 4.5:1", (fg, bg) => {
        expect(ratio(get(fg), get(bg)), `${theme}/${mode} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      });
      it.each(NON_TEXT)("%s against %s is at least 3:1", (fg, bg) => {
        expect(ratio(get(fg), get(bg)), `${theme}/${mode} ${fg} against ${bg}`).toBeGreaterThanOrEqual(3);
      });
    });
  }
}

describe("status colours are semantic", () => {
  it("do not change with the theme", () => {
    for (const mode of ["light", "dark"] as const) {
      const keys = ["dd-success", "dd-success-bg", "dd-warn", "dd-warn-bg", "dd-danger", "dd-danger-bg", "dd-danger-solid", "dd-pending", "dd-pending-bg"];
      for (const theme of THEMES) for (const k of keys) expect(tokens(theme, mode)[k], `${theme}/${mode} ${k}`).toBe(shared[mode][k]);
    }
  });
});
