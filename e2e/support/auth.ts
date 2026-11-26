import path from 'node:path';

import { expect, type Page } from '@playwright/test';

// Written once by e2e/auth.setup.ts, which runs before every other project.
// Playwright sets the working directory to the config's folder, so this
// resolves to <repo>/e2e/.auth/user.json.
export const AUTH_FILE = path.resolve('e2e/.auth/user.json');

async function waitForHydration(page: Page): Promise<void> {
  // Without hydration the form falls back to a native GET submit, which reloads
  // /login with the credentials in the query string instead of signing in.
  const hydrated = () =>
    page.waitForFunction(
      () => {
        const button = document.querySelector('form button[type="submit"]');
        return !!button && Object.keys(button).some((key) => key.startsWith('__reactProps$'));
      },
      null,
      { timeout: 15_000 },
    );

  try {
    await hydrated();
  } catch {
    // Saving a spec makes `next dev` recompile, and a page fetched mid-compile
    // can miss its client chunks and never hydrate. One reload recovers it,
    // instead of failing the setup and with it every dependent test.
    await page.reload();
    await hydrated();
  }
}

export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await waitForHydration(page);
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/home$/);
}
