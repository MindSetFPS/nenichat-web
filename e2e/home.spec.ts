import { expect, test } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

// const newEmail = process.env.E2E_NEW_EMAIL;
// const newPassword = process.env.E2E_NEW_PASSWORD;

test.describe('/home', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/home');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tu nuevo negocio' })).toHaveCount(0);
  });

  // Implement later. It needs its own saved session: add a second login to
  // e2e/auth.setup.ts that writes e2e/.auth/new-user.json, then use it via
  // `test.use({ storageState: NEW_USER_AUTH_FILE })` in a describe block.

  // test('a new user without a business sees the onboarding form', async ({ page }) => {
  //   test.skip(
  //     !newEmail || !newPassword,
  //     'Set E2E_NEW_EMAIL and E2E_NEW_PASSWORD (an account with no business row) in .env.test.',
  //   );

  //   await page.goto('/home');

  //   await expect(page.getByRole('heading', { name: 'Tu nuevo negocio' })).toBeVisible();
  //   await expect(page.getByLabel('Business Name')).toBeVisible();
  //   await expect(page.getByRole('heading', { name: /Buenos días/ })).toHaveCount(0);
  // });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('a user with orders sees the dashboard', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business and orders) in .env.test.',
      );

      await page.goto('/home');

      await expect(page.getByRole('heading', { name: /Buenos días/ })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Valor de ventas diario' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Meta del Mes' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Actividad en Vivo' })).toBeVisible();
    });
  });
});
