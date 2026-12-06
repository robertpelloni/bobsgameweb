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
    // Wait for the canvas/dashboard to mount
    await page.waitForLoadState('networkidle');
    // Capture full-page screenshot for regression comparison
    await expect(page).toHaveScreenshot('main-dashboard.png', {
      fullPage: true,
      maxDiffPixelRatio: 0.02,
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
});
