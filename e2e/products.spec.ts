import { expect, test } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.describe('/products', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/products');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Productos' })).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('the list renders with its columns and actions', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/products');

      await expect(page).toHaveURL(/\/products$/);
      await expect(page.getByRole('heading', { name: 'Productos' })).toBeVisible();

      const emptyState = page.getByRole('heading', { name: 'Sin productos' });
      const table = page.getByRole('table');

      // The page renders exactly one of the two branches: the empty state or
      // the list. Assert whichever this account gets, so the test is meaningful
      // against any tenant.
      await expect(emptyState.or(table)).toBeVisible();

      // The create action is present in both branches.
      await expect(page.getByRole('button', { name: 'Agrega un producto' })).toBeVisible();

      test.skip(
        (await emptyState.count()) > 0,
        'This account has no products, so there is no table to inspect.',
      );

      await expect(table).toBeVisible();
      for (const name of ['Nombre', 'Ventas', 'Precio', 'Stock', 'Activo']) {
        await expect(page.getByRole('columnheader', { name })).toBeVisible();
      }

      await expect(page.getByPlaceholder('Filtrar')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Columnas' })).toBeVisible();
      await expect(page.getByText(/Pagina\s+1 de/)).toBeVisible();
    });

    test('active products come before inactive ones', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/products');

      const switches = page.getByRole('switch');
      test.skip(
        (await switches.count()) === 0,
        'This account has no products, so there is no ordering to check.',
      );

      // The server component sorts is_active true first. Reading the "Activo"
      // switches in DOM order must therefore never show a false followed by a
      // true.
      const activeFlags = await switches.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('aria-checked') === 'true'),
      );

      const firstInactive = activeFlags.indexOf(false);
      if (firstInactive !== -1) {
        expect(activeFlags.slice(firstInactive)).not.toContain(true);
      }
    });

    test('the filter narrows the list and restores it when cleared', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/products');

      const emptyState = page.getByText('No results.', { exact: true });
      const rows = page.getByRole('row');
      test.skip(
        (await emptyState.count()) > 0,
        'This account has no products, so there is nothing to filter.',
      );

      const filter = page.getByPlaceholder('Filtrar');

      await filter.fill('zzz-no-such-product-zzz');
      await expect(emptyState).toBeVisible();

      await filter.fill('');
      await expect(emptyState).toHaveCount(0);
      await expect(rows).not.toHaveCount(0);
    });
  });
});
