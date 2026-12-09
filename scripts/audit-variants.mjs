// Variant-render audit: forces each UIVariants/UIParity combination and verifies the game boots
// cleanly under it. WHY: the standard audit-cdp.mjs only exercises the DEFAULT variant
// (dashboard.grid / leaderboard.podium / parity mode), so a crash in the "list" layout or in
// "innovation" mode (which reveals the 29 advanced cards) would slip through. This loads the
// deployed build once per variant by writing the persisted keys then reloading, and asserts zero
// console errors / uncaught exceptions for each render path. Read-only (no destructive actions).
import { chromium } from 'playwright';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = 'https://bobsgame.com';

const VARIANTS = [
  { name: 'default (grid / podium / parity)', mode: 'parity', vars: {} },
  { name: 'list layouts (dashboard.list / leaderboard.list)', mode: 'parity', vars: { 'dashboard.layout': 'list', 'leaderboard.layout': 'list' } },
  { name: 'innovation (reveals all advanced cards)', mode: 'innovation', vars: {} },
  { name: 'innovation + list layouts', mode: 'innovation', vars: { 'dashboard.layout': 'list', 'leaderboard.layout': 'list' } },
];

(async () => {
  let browser;
  try {
    browser = await chromium.connectOverCDP(CDP);
    console.log('(attached to live Edge CDP)');
  } catch {
    // Live Edge CDP unavailable (its port closed) — fall back to a fresh browser against the same
    // deployed build so the variant render paths can still be verified.
    console.log('(live Edge CDP unavailable — using a fresh browser against the deployed build)');
    browser = await chromium.launch();
  }
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const page = await ctx.newPage();

  // Establish the origin first so localStorage is scoped to it.
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});

  const results = [];
  for (const v of VARIANTS) {
    const consoleErrors = [];
    const pageErrors = [];
    const onConsole = (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    };
    const onErr = (err) => pageErrors.push(String(err && err.stack ? err.stack : err).split('\n')[0]);
    page.on('console', onConsole);
    page.on('pageerror', onErr);

    try {
      // Persist the variant, then reload so the game's UIParity/UIVariants boot reads it.
      await page.evaluate(
        ({ mode, vars }) => {
          localStorage.setItem('bobsgame_display_mode', mode);
          localStorage.setItem('bobsgame_ui_variants', JSON.stringify(vars));
        },
        v,
      );
      await page.reload({ waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
      await page.waitForTimeout(1500); // let PixiJS boot + render the variant

      const ok = consoleErrors.length === 0 && pageErrors.length === 0;
      results.push({ name: v.name, ok, errs: [...consoleErrors.slice(-3), ...pageErrors.slice(-3)] });
    } catch (e) {
      // CDP-attached pages can detach across reloads; report the variant honestly instead of crashing.
      results.push({ name: v.name, ok: false, errs: [`harness/page-closed: ${e?.message ?? e}`] });
    }

    page.off('console', onConsole);
    page.off('pageerror', onErr);
  }

  // Restore defaults so the user's browser is left in the standard state.
  await page
    .evaluate(() => {
      localStorage.setItem('bobsgame_display_mode', 'parity');
      localStorage.setItem('bobsgame_ui_variants', '{}');
    })
    .catch(() => {});

  console.log('=== VARIANT RENDER AUDIT ===');
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
    if (!r.ok) for (const e of r.errs) console.log('    !', String(e).slice(0, 140));
  }
  const fails = results.filter((r) => !r.ok).length;
  console.log(fails === 0 ? 'ALL VARIANTS CLEAN' : `${fails} VARIANT(S) FAILED`);
  await page.close();
  process.exit(fails === 0 ? 0 : 1);
})();