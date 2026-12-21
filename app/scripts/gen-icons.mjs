// Renders src/assets/brand/logo-mark.svg to the PWA icons in public/brand with headless Chrome.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svg = readFileSync(join(root, "src/assets/brand/logo-mark.svg"), "utf8");
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = mkdtempSync(join(tmpdir(), "dd-icons-"));
const out = join(root, "public/brand");

function render(name, size, pad, bg) {
  const inner = Math.round(size * (1 - pad * 2));
  const html = `<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${bg}">
    <div style="width:${inner}px;height:${inner}px">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</div></body></html>`;
  const file = join(tmp, `${name}.html`);
  writeFileSync(file, html);
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", `--window-size=${size},${size}`,
    `--screenshot=${join(out, name)}`, `file://${file}`], { stdio: "ignore" });
}

render("icon-192.png", 192, 0, "transparent");
render("icon-512.png", 512, 0, "transparent");
// Maskable: full-bleed brand green with the mark inside the 80% safe zone.
render("maskable-512.png", 512, 0.1, "#0F5E3E");
render("apple-touch-icon.png", 180, 0, "#F6F1E7");
copyFileSync(join(root, "src/assets/brand/logo-mark.svg"), join(out, "favicon.svg"));
console.log("icons written to public/brand");
