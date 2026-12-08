import { chromium } from "@playwright/test";
const browser = await chromium.launch();
const page = await browser.newPage();
page.on("console", (m) => console.log(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => console.log(`[pageerror] ${e.message}`));
await page.goto("https://bobsgame.com/#puzzle", { waitUntil: "networkidle", timeout: 30000 });
await page.waitForTimeout(3500);
console.log("final hash:", await page.evaluate(() => window.location.hash));
await browser.close();
