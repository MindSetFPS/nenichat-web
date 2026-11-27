import { expect, test } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.describe('/orders', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/orders');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ventas' })).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('the page loads and renders the order list', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business and orders) in .env.test.',
      );

      await page.goto('/orders');

      await expect(page).toHaveURL(/\/orders$/);
      await expect(page.getByRole('heading', { name: 'Ventas' })).toBeVisible();

      // The page renders exactly one branch: the empty state or the table.
      await expect(
        page.getByRole('heading', { name: 'Sin ordenes' }).or(page.getByRole('table')),
      ).toBeVisible();
    });
  });
});
