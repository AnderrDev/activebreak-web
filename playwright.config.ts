import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: 'e2e/.env.e2e', quiet: true });

// Each runner may use its own port (E2E_PORT) so several suites can run at once.
const port = Number(process.env['E2E_PORT'] ?? 4300);

const prod = process.env['E2E_PROD'] === '1';

/** End-to-end tests against the real API (local Docker, http://localhost:3000). */
export default defineConfig({
  testDir: './e2e',
  // One output folder per runner so parallel suites don't wipe each other's traces.
  outputDir: `test-results/${port}`,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
    // The production build registers the Angular service worker, which would bypass page.route mocks.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: {
    // E2E_PROD=1 → production build served statically (no live reload, same bundle as Docker).
    command: prod
      ? `npx ng build && PORT=${port} node scripts/serve-dist.mjs`
      : `npx ng serve --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: prod ? 300_000 : 120_000,
  },
});
