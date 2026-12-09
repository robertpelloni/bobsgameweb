/**
 * Screenshot capture for visual verification of the puzzle game + editors.
 * Not a test — a diagnostic tool. Boots the live app, navigates the dashboard
 * keyboard surface, and saves PNGs to test-results/captures/ so they can be
 * visually inspected to confirm the puzzle game + editors actually render
 * (not blank canvases / broken layouts).
 *
 * Run:  npx tsx scripts/capture-views.mjs   (or node with playwright installed)
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const OUT = "test-results/captures";
mkdirSync(OUT, { recursive: true });

// The app boots directly into the DemoWorld RPG ("Yuu's Room"); the dashboard
// menu is behind Escape (the "Omni-Dashboard (Esc)" button). Keyboard shortcuts
// (1-5 / arrows / Enter) only fire on the dashboard, so we must press Escape first.
// Deterministic deep-link capture (v3.1.29): each scene has a URL hash entry point,
// so we navigate directly instead of blind keystrokes through the dashboard.
const shots = [
  { name: "05-puzzle-game", url: "/#puzzle" },
  { name: "07-editor", url: "/#editor" },
  { name: "08-widget-gallery", url: "/#widgets" },
  { name: "01-boot-rpg", url: "/" },
  { name: "02-menu", url: "/#menu" },
];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  baseURL: "https://bobsgame.com",
});
const page = await ctx.newPage();

const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});

await page.goto("/", { waitUntil: "load", timeout: 30000 });
await page.waitForTimeout(2500);

// Deep-link capture: each shot navigates directly to a scene hash, waits for boot,
// then screenshots. No keystroke navigation needed (deterministic entry points).
for (const s of shots) {
  await page.goto(s.url, { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(3000); // let PixiJS boot + scene fade in
  await page.screenshot({ path: `${OUT}/${s.name}.png` });
  console.log(`captured ${s.name}.png  <- ${s.url}`);
}

console.log(`\nerrors captured (${errors.length}):`);
for (const e of errors) console.log(`  • ${e}`);

await browser.close();
