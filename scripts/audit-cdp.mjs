// E2E audit of bobsgame.com by attaching to the EXISTING Edge instance over CDP :9222.
// WHY: The directive wants a zero-shortcut console/network/functional sweep of the deployed
// site. Attaching to the live Edge (not launching a fresh browser) lets us audit the exact
// build players hit, reusing the user's real profile/session. We open a dedicated tab so we
// never disturb existing tabs, then drive the game and capture telemetry.
import { chromium } from 'playwright-core';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = 'https://bobsgame.com';

(async () => {
  let browser;
  try {
    browser = await chromium.connectOverCDP(CDP);
  } catch (e) {
    console.log('CDP_CONNECT_FAIL:', e.message);
    process.exit(2);
  }
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const page = await ctx.newPage();

  const consoleErrors = [];
  const consoleWarnings = [];
  const pageErrors = [];
  const failedRequests = [];
  const httpErrors = [];

  page.on('console', (msg) => {
    const t = msg.type();
    const text = msg.text();
    if (t === 'error') consoleErrors.push(text);
    else if (t === 'warning') consoleWarnings.push(text);
  });
  page.on('pageerror', (err) => pageErrors.push(String(err && err.stack ? err.stack : err).split('\n').slice(0, 3).join(' | ')));
  page.on('requestfailed', (req) => {
    const f = req.failure();
    failedRequests.push(`${req.method()} ${req.url().slice(0, 90)} :: ${f ? f.errorText : 'unknown'}`);
  });
  page.on('response', (res) => {
    const s = res.status();
    if (s >= 400) httpErrors.push(`${s} ${res.request().method()} ${res.url().slice(0, 90)}`);
  });

  const routes = [
    { name: 'root', url: BASE + '/' },
    { name: 'hash-puzzle', url: BASE + '/#puzzle' },
    { name: 'hash-cartridge', url: BASE + '/#cartridge=TEST' },
    { name: 'hash-play', url: BASE + '/#play' },
    { name: 'hash-replay', url: BASE + '/#replay' },
    { name: 'healthz', url: 'https://ws.bobsgame.com/healthz' },
    { name: 'daily-board', url: 'https://ws.bobsgame.com/daily/highscores?date=2026-12-08' },
  ];

  const results = [];
  for (const r of routes) {
    const before = {
      ce: consoleErrors.length, cw: consoleWarnings.length, pe: pageErrors.length,
      fr: failedRequests.length, he: httpErrors.length,
    };
    let status = 'PASS', note = '';
    try {
      const resp = await page.goto(r.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(1800); // allow hydration + game boot
      const httpStatus = resp ? resp.status() : 0;
      if (httpStatus >= 400) { status = 'FAIL'; note = `HTTP ${httpStatus}`; }
      // Blank/white-screen detection for the SPA root.
      if (r.name === 'root') {
        const bodyLen = await page.evaluate(() => (document.body ? document.body.textContent.trim().length : 0));
        const canvas = await page.evaluate(() => document.querySelectorAll('canvas').length);
        note += ` bodyChars=${bodyLen} canvases=${canvas}`;
        if (bodyLen < 20 && canvas === 0) { status = 'FAIL'; note += ' (blank screen)'; }
      }
    } catch (e) {
      status = 'FAIL'; note = e.message.slice(0, 80);
    }
    const delta = {
      consoleErrors: consoleErrors.length - before.ce,
      consoleWarnings: consoleWarnings.length - before.cw,
      pageErrors: pageErrors.length - before.pe,
      failedRequests: failedRequests.length - before.fr,
      httpErrors: httpErrors.length - before.he,
    };
    results.push({ route: r.name, status, note, ...delta });
  }

  console.log('\n=== COVERAGE MATRIX ===');
  for (const r of results) {
    console.log(`${r.status.padEnd(5)} ${r.route.padEnd(14)} ${r.note} | +err:${r.consoleErrors} +warn:${r.consoleWarnings} +pageErr:${r.pageErrors} +reqFail:${r.failedRequests} +http:${r.httpErrors}`);
  }
  console.log('\n=== CONSOLE ERRORS (dedup) ===');
  [...new Set(consoleErrors)].slice(0, 15).forEach((e) => console.log(' -', e.slice(0, 160)));
  console.log('\n=== PAGE ERRORS (uncaught) ===');
  [...new Set(pageErrors)].slice(0, 10).forEach((e) => console.log(' -', e.slice(0, 200)));
  console.log('\n=== FAILED REQUESTS ===');
  [...new Set(failedRequests)].slice(0, 15).forEach((e) => console.log(' -', e));
  console.log('\n=== HTTP 4xx/5xx ===');
  [...new Set(httpErrors)].slice(0, 15).forEach((e) => console.log(' -', e));
  console.log('\n=== CONSOLE WARNINGS (dedup, first 8) ===');
  [...new Set(consoleWarnings)].slice(0, 8).forEach((e) => console.log(' -', e.slice(0, 140)));

  await page.close().catch(() => {});
  await browser.close().catch(() => {});
  console.log('\nAUDIT_DONE');
})().catch((e) => { console.log('AUDIT_FATAL:', e.message); process.exit(1); });
