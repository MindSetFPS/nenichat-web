import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env', quiet: true });
loadEnv({ path: '.env.test', quiet: true, override: true });

const PORT = 5102;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  fullyParallel: true,
  // Tests run against `next dev`, which compiles routes on demand. Concurrent
  // workers hitting the same route make Next read a manifest while it is still
  // being written ("Manifest file is empty"), so keep a single worker.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  expect: {
    timeout: 35_000,
  },
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 35_000,
    launchOptions: {
      slowMo: process.env.CI ? 0 : 5_000,
    },
  },
  projects: [
    // Signs in once per run and writes e2e/.auth/user.json for the tests that
    // opt in with `test.use({ storageState: AUTH_FILE })`.
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts$/,
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: 'pnpm run dev',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
