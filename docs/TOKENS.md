# Design tokens (from the DS board)

> **Theme change (2026-12-22): the green palette below is no longer the default.** The default is **Indigo**; users can pick Indigo, Ocean, Violet, Rose, Amber, Slate or Green (Appearance screen, `/appearance`), each in light and dark. This deliberately differs from the approved PNGs in design/png (they show green). The tables below still describe structure, sizes and the **Green** theme values; the live values are in `app/src/styles/theme.css`.
> - **Per theme** (set in `[data-theme="x"]` and `.dark[data-theme="x"]`): `bg`, `surface2`, `primary`, `on-primary`, `primary-soft` (tint for selected rows, icon tiles, active nav), `ring`, `hero`, `on-hero`, `hero-muted`, `vendor-1`, `chart-1..5`.
> - **Shared** (same in every theme): `surface`, `text`, `muted`, `border` (subtle), `accent` (amber), and all status colours (success, warn, danger, pending, banner). "Delivered" and "paid" stay green, "not delivered" and "due" red, in every theme, and always carry an icon or text.
> - **New `input-border`** (light #797F91, dark #707789): edges of inputs, selects, outline buttons, chips, steppers and the off switch; at least 3:1 on page, card and tint. Cards and dividers keep the subtle `border`.
> - Appearance storage: localStorage `dd-color-theme` and `dd-theme` (light/dark/system), applied by an inline script in index.html before React; copied to `users/{uid}.theme` and `themeMode` once at sign-in. `<meta name="theme-color">` follows the theme's `--dd-bg` at run time; the manifest (static) uses the Indigo page colour.
> - `app/src/styles/theme-contrast.test.ts` fails if any theme (light or dark) drops below 4.5:1 for text pairs or 3:1 for input edges, focus ring, primary and chart colours.

These are the source of truth for the theme. Everything is defined once as CSS variables in `app/src/styles/theme.css`, with `:root` for light and `.dark` for dark. Components never use raw hex.

## Colours
| Token | Light | Dark | Use |
|---|---|---|---|
| bg | #F6F1E7 | #0C1812 | page background |
| surface | #FFFFFF | #13241B | cards, rows, sheets |
| surface2 | #EEE7D8 | #1A3025 | pressed row, secondary button, progress track |
| text | #17251D | #EAF1EA | body text; toast background |
| muted | #546055 | #A5B8AA | captions, meta (keep at least 4.5:1) |
| border | #E0D7C4 | #27402F | dividers, inputs, outline buttons |
| primary | #0F5E3E | #4FCB8E | primary button, active nav, links |
| on-primary | #FFFFFF | #05241A | text on primary |
| accent | #E39A1E | #F2B84B | amber: pending count, hero progress, logo dot |
| on-accent | #2B1B00 | #2B1B00 | text on accent |
| hero | #0F4A33 | #16402F | "Load the van" block |
| on-hero | #F6F1E7 | #EAF1EA | text on hero |
| hero-muted | #B9D3C3 | #A5C9B4 | hero labels |
| ring | #0F5E3E | #4FCB8E | focus |

## Status colours (always paired with an icon)
| Status | fg light / bg light | fg dark / bg dark | Lucide icon |
|---|---|---|---|
| success (delivered, paid) | #0B6B3A / #DDF1E4 | #74E0A6 / #12392A | check |
| warn (skipped, changed, partial) | #7A4600 / #FBE8BD | #F2B84B / #3A2D0F | circle-minus |
| danger (not delivered, dues) | #A3261B / #FBE1DC | #FF9C90 / #40211D | circle-x |
| pending | #4F5A52 / #E9E4D8 | #B9C6BD / #223329 | clock |

- The delivered row icon is a filled primary circle with a white check.
- The swipe action is a solid danger strip, 84 px wide, with white text: tokens `danger-solid` (#A3261B light / #B3261E dark) and `on-danger` (#FFFFFF).

## Typography
- **Fonts:** headings use `'Baloo 2'` 700 (letter-spacing -0.005em). Body uses `'Noto Sans'` 400/500/600/700. `'Noto Sans Devanagari'` is the fallback in both stacks. Self-host the fonts with @fontsource so they work offline.
- **Numbers:** always `font-variant-numeric: tabular-nums`.

| Style | Size/line | Font, weight |
|---|---|---|
| display | 36/1.1 | Baloo 700 |
| heading (page h1) | 26/1.2 (TD_m "Today" 32) | Baloo 700 |
| h2 / sheet title | 22/1.2 | Baloo 700 |
| section | 20/1.2 | Baloo 700 |
| card header (society) | 19/1.2 | Baloo 700 |
| hero label | 15, uppercase, .06em | Baloo 700, hero-muted |
| row name | 17/1.25 | Noto 600 |
| body | 16/1.45 | Noto 400 |
| label | 15 | Noto 600 |
| caption | 14 | Noto 400, muted |
| chip / meta | 13/1.2 | Noto 600 / 400 muted |
| amount hero | 32 | 700 tabular |
| amount | 30 | 700 tabular |
| amount delta | 24 | 700, danger or success |
| stepper value | 24 | 700 |
| row quantity | 22/1, unit 14/600 muted | 700 |
| progress "8 / 18" | 15 | 700 muted (done count in text colour) |

## Spacing, radius, borders, elevation, sizes
- **Spacing:** 4, 8, 12, 16, 24. Page padding is 16, rows 10×16, headers 12×16, sheets 20.
- **Radius:**
  - 10: field, small button
  - 12: button, stepper
  - 14: card, toast
  - 16: empty state
  - 20: hero card (desktop); 0 0 28 28 for the mobile hero
  - 24 24 0 0: sheet
  - 999: chip, pill, filter
  - 9: progress (5 px high)
- **Borders:** 1 px for cards and dividers, 1.5 px for inputs and outline buttons, 2 px for focus and error inputs.
- **Focus:** 2 px primary border plus `outline: 3px solid var(--success-bg)`.
- **Elevation:** flat, so use dividers and tone. The only shadow is on the toast: light `0 6px 18px rgba(8,20,14,.18)`, dark `.22`.
- **Heights:**
  - 48: button, input, stepper button (48×48)
  - 64: list row
  - 56: card or society header
  - 44: filter pill, toast Undo
  - 52: sheet radio row, toast
  - 36: status circle in a row
- **Icons:** Lucide, stroke 2. Chips and status circles use 2.5; the toast and sync check use 3. Sizes are 14 (chip), 16 (sync), 20 (button, row), 22 (chevron) and 28 (empty state).

## Component styles (short)
- **Button** (48 high, padding 0 18, radius 12, 16/700, 20 px icon, gap 8):
  - primary: primary background
  - secondary: surface2 background
  - outline: 1.5 border
  - ghost: primary text
  - destructive: danger-bg background, 1.5 danger border, danger text
  - disabled: opacity .45
- **Chip:** pill, padding 4 10 4 8, 13/600, 14 px icon. The qty-change chip ("Qty 1 L → 0.5 L") uses the warn style.
- **Input:** 48 high, radius 10, 1.5 border on surface. The label is 15/600 with a 6 px gap. The error message sits below in danger with a circle-x icon.
- **Toast:** background `text`, foreground `bg` (so it inverts in dark), radius 14, 52 high, padding 6 6 6 16, underlined Undo button.
- **Sync indicator:**
  - "All synced": success, check icon
  - "Syncing…": muted, refresh icon
  - "Offline · N saved on phone": warn, wifi-off icon
- **Sheet:** grabber 44×5 in border colour. Radio is 22 px with a 2 px border and a 10 px primary dot.
- **Empty state:** dashed 1.5 border, radius 16, 56 px success-bg circle.
- **Currency:** Indian grouping (₹1,25,000).

## Proposed `app/src/styles/theme.css`
The shadcn variable names map onto the DS variables. Keep the DS names (`--dd-*`) as the single source.

```css
@import "tailwindcss";
@custom-variant dark (&:is(.dark *));

:root {
  --dd-bg:#F6F1E7; --dd-surface:#FFFFFF; --dd-surface2:#EEE7D8; --dd-text:#17251D;
  --dd-muted:#546055; --dd-border:#E0D7C4; --dd-primary:#0F5E3E; --dd-on-primary:#FFFFFF;
  --dd-accent:#E39A1E; --dd-on-accent:#2B1B00; --dd-hero:#0F4A33; --dd-on-hero:#F6F1E7;
  --dd-hero-muted:#B9D3C3; --dd-ring:#0F5E3E;
  --dd-success:#0B6B3A; --dd-success-bg:#DDF1E4; --dd-warn:#7A4600; --dd-warn-bg:#FBE8BD;
  --dd-danger:#A3261B; --dd-danger-bg:#FBE1DC; --dd-pending:#4F5A52; --dd-pending-bg:#E9E4D8;
  --dd-shadow-toast:0 6px 18px rgba(8,20,14,.18);
  --radius:12px;

  /* shadcn mapping */
  --background:var(--dd-bg); --foreground:var(--dd-text);
  --card:var(--dd-surface); --card-foreground:var(--dd-text);
  --popover:var(--dd-surface); --popover-foreground:var(--dd-text);
  --primary:var(--dd-primary); --primary-foreground:var(--dd-on-primary);
  --secondary:var(--dd-surface2); --secondary-foreground:var(--dd-text);
  --muted:var(--dd-surface2); --muted-foreground:var(--dd-muted);
  --accent:var(--dd-surface2); --accent-foreground:var(--dd-text); /* shadcn hover tone */
  --destructive:var(--dd-danger); --border:var(--dd-border); --input:var(--dd-border);
  --ring:var(--dd-ring);
}
.dark {
  --dd-bg:#0C1812; --dd-surface:#13241B; --dd-surface2:#1A3025; --dd-text:#EAF1EA;
  --dd-muted:#A5B8AA; --dd-border:#27402F; --dd-primary:#4FCB8E; --dd-on-primary:#05241A;
  --dd-accent:#F2B84B; --dd-hero:#16402F; --dd-on-hero:#EAF1EA; --dd-hero-muted:#A5C9B4;
  --dd-ring:#4FCB8E;
  --dd-success:#74E0A6; --dd-success-bg:#12392A; --dd-warn:#F2B84B; --dd-warn-bg:#3A2D0F;
  --dd-danger:#FF9C90; --dd-danger-bg:#40211D; --dd-pending:#B9C6BD; --dd-pending-bg:#223329;
  --dd-shadow-toast:0 6px 18px rgba(8,20,14,.22);
}

@theme inline {
  --color-background:var(--background); --color-foreground:var(--foreground);
  --color-card:var(--card); --color-card-foreground:var(--card-foreground);
  --color-popover:var(--popover); --color-popover-foreground:var(--popover-foreground);
  --color-primary:var(--primary); --color-primary-foreground:var(--primary-foreground);
  --color-secondary:var(--secondary); --color-secondary-foreground:var(--secondary-foreground);
  --color-muted:var(--muted); --color-muted-foreground:var(--muted-foreground);
  --color-accent:var(--accent); --color-accent-foreground:var(--accent-foreground);
  --color-destructive:var(--destructive); --color-border:var(--border);
  --color-input:var(--input); --color-ring:var(--ring);
  --color-surface:var(--dd-surface); --color-surface2:var(--dd-surface2);
  --color-amber:var(--dd-accent); --color-on-amber:var(--dd-on-accent);
  --color-hero:var(--dd-hero); --color-on-hero:var(--dd-on-hero); --color-hero-muted:var(--dd-hero-muted);
  --color-success:var(--dd-success); --color-success-bg:var(--dd-success-bg);
  --color-warn:var(--dd-warn); --color-warn-bg:var(--dd-warn-bg);
  --color-danger:var(--dd-danger); --color-danger-bg:var(--dd-danger-bg);
  --color-pending:var(--dd-pending); --color-pending-bg:var(--dd-pending-bg);
  --font-display:'Baloo 2','Noto Sans Devanagari',sans-serif;
  --font-sans:'Noto Sans','Noto Sans Devanagari',system-ui,sans-serif;
  --radius-field:10px; --radius-btn:12px; --radius-card:14px; --radius-empty:16px;
  --radius-hero:20px; --radius-sheet:24px;
  --shadow-toast:var(--dd-shadow-toast);
}
```

The DS "accent" (amber) is exposed as `amber`, because shadcn reserves `accent` for hover tone.

## Vendor identity colours (added in Step 6)
The customer app tells a customer's vendors apart with a colour dot, chip outline and calendar accent (CustomerHome, C1, CHO_d show a green first vendor and a blue second one). The DS board has no token for it, so these were added: `vendor-1` #0F5E3E / #4FCB8E (= primary), `vendor-2` #2F4AA0 / #8FA6F2 (blue, read from the boards), `vendor-3` #8A3A7E / #E3A0D8 (invented, for a third vendor). Defined as `--dd-vendor-1..3` in theme.css.

`qr-ink` #17251D and `qr-paper` #FFFFFF (Phase 2 Step 3, C7/PQ_d): the UPI QR stays dark on light in both themes, because inverted codes do not scan in many UPI apps. Defined as `--dd-qr-ink` / `--dd-qr-paper` in theme.css (same values in dark).
