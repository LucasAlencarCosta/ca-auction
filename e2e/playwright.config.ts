import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { API_PORT, API_URL, DATABASE_URL, REPO_ROOT, TURNSTILE_SECRET_KEY, TURNSTILE_SITE_KEY, VIDEOS_RAW_DIR, WEB_PORT, WEB_URL } from './support/env';

/**
 * Projects:
 *  - chromium: regular tests in e2e/tests (parallel; trace + screenshot on failure).
 *  - demo: narrated video recordings in e2e/demo (1280x800, slowMo, one worker; `npm run demo`).
 *  - promo: the 1080p presentation film in e2e/promo (own CDP screencast recorder; `npm run promo`, then `npm run promo:render`).
 * The API runs with TEST_MODE=1 against a freshly created database (leiloes_e2e); the web runs through Vite.
 */
export default defineConfig({
  testDir: '.',
  globalSetup: './support/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: { baseURL: WEB_URL, locale: 'en-US' },
  projects: [
    {
      name: 'chromium',
      testDir: './tests',
      use: { ...devices['Desktop Chrome'], trace: 'retain-on-failure', screenshot: 'only-on-failure', video: 'off' },
    },
    {
      name: 'demo',
      testDir: './demo',
      testMatch: '**/*.demo.spec.ts',
      fullyParallel: false,
      timeout: 180_000,
      outputDir: VIDEOS_RAW_DIR,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        video: { mode: 'on', size: { width: 1280, height: 800 } },
        trace: 'off',
        screenshot: 'off',
        launchOptions: { slowMo: 250 },
      },
    },
    {
      name: 'promo',
      testDir: './promo',
      testMatch: '**/*.promo.spec.ts',
      fullyParallel: false,
      timeout: 1_500_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 }, // x1.5 device scale = crisp 1920x1080 frames, UI sized for a video
        deviceScaleFactor: 1.5,
        video: 'off',
        trace: 'off',
        screenshot: 'off',
        launchOptions: { args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--hide-scrollbars'] },
      },
    },
  ],
  webServer: [
    {
      // The database must exist before the API boots, so preparing it is part of the API command.
      command: 'npm run build:shared && npm run build -w @leiloes/api && node e2e/support/prepare-db.cjs && node apps/api/dist/main.js',
      cwd: REPO_ROOT,
      url: `${API_URL}/api/health`,
      timeout: 240_000,
      reuseExistingServer: !process.env.CI,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        PORT: String(API_PORT),
        TEST_MODE: '1',
        DATABASE_URL,
        TURNSTILE_SECRET_KEY,
        TURNSTILE_ENFORCE: '1',
        COOKIE_SECURE: '0',
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      cwd: path.join(REPO_ROOT, 'apps', 'web'),
      url: WEB_URL,
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: { VITE_API_TARGET: API_URL, VITE_TURNSTILE_SITE_KEY: TURNSTILE_SITE_KEY },
    },
  ],
});
