import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { test } from '@playwright/test';

import { AUTH_FILE, submitLogin } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
// Reuse the cached storage state when one exists. CI starts with no cached file
// because e2e/.auth/ is gitignored, so it signs in normally. Set
// E2E_REFRESH_SESSION=1 to force a fresh sign-in when the cached one expired.
const reuseCachedSession = existsSync(AUTH_FILE) && process.env.E2E_REFRESH_SESSION !== '1';

test('sign in once and save the session', async ({ page }) => {
  mkdirSync(dirname(AUTH_FILE), { recursive: true });

  if (reuseCachedSession) {
    // Keep the cached session file untouched so the signed-in projects can use it.
    // This is a passing no-op (not a skip) so dependent projects always run.
    test.info().annotations.push({
      type: 'session',
      description: `Reusing cached session at ${AUTH_FILE}.`,
    });
    return;
  }

  if (!email || !password) {
    // Dependent projects create their contexts from this file, so it has to
    // exist even when there is nothing to sign in with. Their tests skip.
    writeFileSync(AUTH_FILE, JSON.stringify({ cookies: [], origins: [] }));
    test.skip(true, 'Set E2E_EMAIL and E2E_PASSWORD in .env.test to save a session.');
    return;
  }

  await page.goto('/login');
  await submitLogin(page, email, password);
  await page.context().storageState({ path: AUTH_FILE });
});
