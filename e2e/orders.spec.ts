import { expect, test, type APIRequestContext } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

interface ApiOrder {
  order_number: number;
}

async function pickOrderNumber(request: APIRequestContext): Promise<number | null> {
  const response = await request.get('/api/orders?period=all');
  if (!response.ok()) return null;

  const orders: ApiOrder[] = await response.json();
  return orders[0]?.order_number ?? null;
}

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

    test('the edit page renders the order form prefilled', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business and orders) in .env.test.',
      );

      const orderNumber = await pickOrderNumber(page.request);
      test.skip(orderNumber === null, 'This account has no orders to edit.');

      await page.goto(`/orders/${orderNumber}/edit`);

      await expect(page).toHaveURL(new RegExp(`/orders/${orderNumber}/edit$`));
      await expect(
        page.getByRole('heading', { name: `Editar Orden #${orderNumber}` }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Actualizar Orden' })).toBeVisible();
      await expect(page.getByLabel('Estado de la orden')).toBeVisible();
      await expect(page.getByLabel('Método de pago')).toBeVisible();
    });

    test('the new order page renders the create form', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/orders/new');

      await expect(page).toHaveURL(/\/orders\/new$/);
      await expect(page.getByRole('heading', { name: 'Crear Nueva Orden' })).toBeVisible();
      await expect(page.getByText('Cliente', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Estado de la orden')).toBeVisible();
      await expect(page.getByLabel('Método de pago')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Crear Orden' })).toBeVisible();
    });
  });
});
