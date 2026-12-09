// Functional check of the Daily Challenge cloud interface from the LIVE page origin.
// WHY: a curl test proves the endpoint responds, but only a real browser fetch proves the
// client→server path works (CORS, credentials, response schema) the way the game will use it.
// We attach to Edge over CDP, load the deployed game, and issue the exact fetch the
// LeaderboardScene/PuzzleScene issue, then validate the response shape.
import { chromium } from 'playwright-core';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const BASE = 'https://bobsgame.com';

(async () => {
  const browser = await chromium.connectOverCDP(CDP);
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(1500);

  const result = await page.evaluate(async () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const out = { dateStr };
    try {
      // 1) GET today's board (what LeaderboardScene.loadDailyBoard does).
      const getRes = await fetch(`https://ws.bobsgame.com/daily/highscores?date=${dateStr}`);
      const getData = await getRes.json();
      out.get = { status: getRes.status, ok: getData.ok, entries: (getData.entries || []).length };

      // 2) POST a labeled test score (what PuzzleScene.submitDailyChallengeScore does).
      const postRes = await fetch('https://ws.bobsgame.com/daily/highscores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '[QA-AUDIT-TEST]', score: 1, lines: 1, date: dateStr }),
      });
      const postData = await postRes.json();
      out.post = { status: postRes.status, ok: postData.ok, rank: postData.rank };

      // 3) Re-GET to confirm the test row is visible on the board (cleanup target).
      const reRes = await fetch(`https://ws.bobsgame.com/daily/highscores?date=${dateStr}`);
      const reData = await reRes.json();
      out.reget = { entries: (reData.entries || []).length };
    } catch (e) {
      out.error = String(e);
    }
    return out;
  });

  console.log('=== Daily Challenge cloud-interface functional check (from live page origin) ===');
  console.log(JSON.stringify(result, null, 2));
  const pass = result.get && result.get.ok && result.post && result.post.ok && !result.error;
  console.log(pass ? 'FUNCTIONAL_PASS' : 'FUNCTIONAL_FAIL');

  await page.close().catch(() => {});
  await browser.close().catch(() => {});
})().catch((e) => { console.log('FUNC_FATAL:', e.message); process.exit(1); });
