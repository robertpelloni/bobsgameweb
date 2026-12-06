import { defineConfig } from '@playwright/test';

/**
 * Playwright visual regression config for bobsgameweb.
 *
 * Tests run against the live Hetzner production site (https://bobsgame.com)
 * and capture screenshots of key dashboard surfaces for visual regression.
 * Snapshots are stored in `__screenshots__/` and compared on subsequent runs.
 */
export default defineConfig({
  testDir: './src/__tests__/visual',
  snapshotDir: './src/__tests__/__screenshots__',
  timeout: 30_000,
  retries: 1,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'https://bobsgame.com',
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
