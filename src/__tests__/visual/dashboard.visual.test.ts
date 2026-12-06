import { test, expect } from '@playwright/test';

/**
 * Visual regression tests for bobsgameweb dashboard surfaces.
 *
 * These tests navigate to key production routes and capture screenshots
 * for pixel-level comparison across deploys. Catches visual regressions
 * (broken layouts, missing assets, CSS drift) that unit tests cannot.
 *
 * Runs against live Hetzner production (https://bobsgame.com).
 */
test.describe('Dashboard Visual Regression', () => {
  test('main dashboard renders', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveScreenshot('main-dashboard.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.10,
      maxDiffPixels: 5000,
    });
  });

  test('health endpoint responds', async ({ request }) => {
    const resp = await request.get('https://ws.bobsgame.com/healthz');
    expect(resp.ok()).toBeTruthy();
    const body = await resp.json();
    expect(body.ok).toBe(true);
    expect(body.service).toBe('bobsgameweb-socket-server');
  });

  test('frontend serves 200', async ({ request }) => {
    const resp = await request.get('https://bobsgame.com/');
    expect(resp.status()).toBe(200);
  });

  test('deep-link cartridge route loads', async ({ page }) => {
    await page.goto('/#cartridge=test');
    await page.waitForLoadState('networkidle');
    // Verify the page doesn't crash on a malformed cartridge hash
    const body = await page.textContent('body');
    expect(body).toBeTruthy();
  });

  test('deep-link play route loads', async ({ page }) => {
    await page.goto('/#play=test');
    await page.waitForLoadState('networkidle');
    const body = await page.textContent('body');
    expect(body).toBeTruthy();
  });

  test('API chat endpoint responds', async ({ request }) => {
    const resp = await request.post('https://ws.bobsgame.com/api/chat', {
      data: { message: '[QA-AUDIT-TEST] visual regression ping' },
    });
    // 200 or 400 both acceptable — the endpoint must not 500
    expect(resp.status()).toBeLessThan(500);
  });

  test('API memory endpoint responds', async ({ request }) => {
    const resp = await request.get('https://ws.bobsgame.com/api/memory');
    expect(resp.status()).toBeLessThan(500);
  });

  test('no console errors on main dashboard', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // Filter out known benign errors (e.g., WebSocket reconnect attempts)
    const critical = errors.filter(
      (e) => !e.includes('WebSocket') && !e.includes('ERR_CONNECTION')
    );
    expect(critical).toHaveLength(0);
  });
});
