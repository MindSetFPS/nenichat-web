import { expect, test } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.describe('/contacts', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/contacts');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Contactos' })).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('a signed-in user sees the contacts table', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/contacts');

      await expect(page).toHaveURL(/\/contacts$/);
      await expect(page.getByRole('heading', { name: 'Contactos' })).toBeVisible();
      await expect(page.getByRole('table')).toBeVisible();

      await expect(page.getByRole('columnheader', { name: 'Contacto' })).toBeVisible();
      await expect(page.getByRole('columnheader', { name: 'Ultima interacción' })).toBeVisible();
      await expect(page.getByRole('columnheader', { name: 'Creado' })).toBeVisible();

      await expect(page.getByPlaceholder('Filtrar')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Columnas' })).toBeVisible();
      await expect(page.getByText(/Pagina\s+1 de/)).toBeVisible();
    });

    test('the filter input narrows the table and restores it when cleared', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/contacts');

      const emptyState = page.getByText('No results.', { exact: true });
      test.skip(
        (await emptyState.count()) > 0,
        'This account has no contacts, so there is nothing to filter.',
      );

      const filter = page.getByPlaceholder('Filtrar');

      await filter.fill('zzz-no-such-contact-zzz');
      await expect(emptyState).toBeVisible();

      await filter.fill('');
      await expect(emptyState).toHaveCount(0);
    });
  });
});
