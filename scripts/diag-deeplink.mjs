import { chromium } from "@playwright/test";
const target = process.argv[2] || "/#puzzle";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
try {
  await page.goto(target.startsWith("http") ? target : "https://bobsgame.com" + target, { waitUntil: "domcontentloaded", timeout: 20000 });
} catch (e) {
  logs.push(`[goto] ${e.message.split("\n")[0]}`);
}
await page.waitForTimeout(4500); // let the scene stack settle + render
try {
  const stack = await page.evaluate(() => {
    const bg = window.__bg; const sm = bg && bg.StateManager;
    return { stack: sm && sm.stack ? sm.stack.map((s) => s.name) : null, current: sm && sm.current ? sm.current.name : null };
  });
  console.log("SCENE STACK:", JSON.stringify(stack));
} catch (e) { console.log("SCENE STACK read failed:", e.message.split("\n")[0]); }
console.log(`\n===== LOGS for ${target} =====`);
for (const l of logs) console.log(l);
try { await page.screenshot({ path: `test-results/captures/diag.png`, timeout: 6000, animations: "disabled" }); console.log("(screenshot saved)"); } catch (e) { console.log("(screenshot skipped:", e.message.split("\n")[0], ")"); }
await browser.close();
