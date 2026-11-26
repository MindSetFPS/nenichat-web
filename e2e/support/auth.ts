import { expect, type Page } from '@playwright/test';

async function waitForHydration(page: Page): Promise<void> {
  // Without hydration the form falls back to a native GET submit, which reloads
  // /login with the credentials in the query string instead of signing in.
  await page.waitForFunction(() => {
    const button = document.querySelector('form button[type="submit"]');
    return !!button && Object.keys(button).some((key) => key.startsWith('__reactProps$'));
  });
}

export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await waitForHydration(page);
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await submitLogin(page, email, password);
}
