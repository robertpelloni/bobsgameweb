import { test, expect, Page } from '@playwright/test';

/**
 * Production smoke + console-telemetry suite (ROADMAP Phase 6).
 *
 * WHY: The bob's game port has a recurring failure mode — runtime crashes that
 * only surface in the browser (PixiJS circular-ref JSON, undefined block colors,
 * missing renderer guards). `tsc` + `vite build` cannot catch these. This suite
 * loads the live production build and asserts:
 *   1. The page loads and the PixiJS canvas mounts (no white screen).
 *   2. Zero uncaught exceptions / zero console.error during boot + idle.
 *   3. All critical network requests succeed (no 4xx/5xx on hashed chunks).
 *
 * It also captures a baseline screenshot of the boot frame for visual regression.
 * Run: `npx playwright test src/__tests__/visual/production-smoke.spec.ts`
 *
 * SAFETY: Read-only. Navigates and observes only; no destructive actions, no
 * account writes, no billing. Screenshots are local artifacts.
 */

/** Collects console errors, page errors, and failed requests for the whole test. */
interface Telemetry {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: { url: string; status: number | null; failure: string | null }[];
}

function attachTelemetry(page: Page): Telemetry {
  const t: Telemetry = { consoleErrors: [], pageErrors: [], failedRequests: [] };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      t.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    t.pageErrors.push(err.stack ?? err.message);
  });

  page.on('requestfailed', (req) => {
    t.failedRequests.push({
      url: req.url(),
      status: null,
      failure: req.failure()?.errorText ?? 'unknown',
    });
  });

  page.on('response', (resp) => {
    if (resp.status() >= 400) {
      t.failedRequests.push({
        url: resp.url(),
        status: resp.status(),
        failure: `HTTP ${resp.status()}`,
      });
    }
  });

  return t;
}

test.describe('Production smoke — bobsgame.com', () => {
  test('boots to a rendered canvas with zero console/page errors', async ({ page }) => {
    const telemetry = attachTelemetry(page);

    await page.goto('/', { waitUntil: 'networkidle', timeout: 25_000 });

    // The game mounts a PixiJS <canvas>. Its presence proves the bundle executed
    // and the renderer initialized (catches white-screen / boot-crash failures).
    const canvas = page.locator('canvas');
    await expect(canvas.first()).toBeVisible({ timeout: 15_000 });

    // Allow the ticker to run a few frames so deferred boot errors surface.
    await page.waitForTimeout(2_000);

    // Zero-tolerance assertions on runtime health.
    expect(
      telemetry.pageErrors,
      `Uncaught page exceptions:\n${telemetry.pageErrors.join('\n---\n')}`,
    ).toEqual([]);
    expect(
      telemetry.consoleErrors,
      `Console errors:\n${telemetry.consoleErrors.join('\n---\n')}`,
    ).toEqual([]);

    // Filter failed requests: ignore favicon/ads noise, assert game assets load.
    const criticalFailures = telemetry.failedRequests.filter(
      (f) =>
        !/favicon|\.map$|analytics|google-analytics|doubleclick/i.test(f.url) &&
        // A 404 on a hashed chunk is a real deploy problem; surface it.
        (/\.js$|\.css$|\.wasm$|\.json$|healthz|api\//i.test(f.url) || (f.status ?? 0) >= 500),
    );
    expect(
      criticalFailures,
      `Critical network failures:\n${JSON.stringify(criticalFailures, null, 2)}`,
    ).toEqual([]);

    // Capture the boot frame as a REVIEW ARTIFACT (not a strict comparison): the live
    // game renders a YouTube video embed + animated HUD whose pixels change every frame,
    // so `toHaveScreenshot` can never match and would fail every run. The functional gates
    // above (canvas + zero errors + no critical network failures) are the real smoke check;
    // this PNG is captured for human/regression review only.
    await page.screenshot({ path: 'test-results/boot-frame.png', fullPage: false });
  });

  test('main menu surface renders (canvas has non-trivial content)', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle', timeout: 25_000 });
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1_500);

    // Assert the canvas actually painted something (not a blank black frame).
    // We read pixel variance via toDataURL length — a blank canvas compresses to
    // a tiny PNG, a rendered menu is larger. Cheap heuristic, no pixel deps.
    const dataUrlLength = await page.evaluate(() => {
      const c = document.querySelector('canvas') as HTMLCanvasElement | null;
      if (!c) return 0;
      try {
        return c.toDataURL('image/png').length;
      } catch {
        // WebGL canvas may be tainted; return -1 to signal "rendered but unreadable".
        return -1;
      }
    });
    // -1 (tainted WebGL) or a large PNG both prove rendering; 0 = no canvas.
    expect(dataUrlLength).not.toBe(0);
    if (dataUrlLength > 0) {
      // A blank 1280x720 PNG is well under 5KB of base64; a menu is far larger.
      expect(
        dataUrlLength,
        'Canvas appears blank (PNG too small — likely nothing rendered)',
      ).toBeGreaterThan(5_000);
    }
  });
});
