import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { test } from '@playwright/test';

import { AUTH_FILE, submitLogin } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test('sign in once and save the session', async ({ page }) => {
  mkdirSync(dirname(AUTH_FILE), { recursive: true });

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
