import { expect, test, type Page } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

/**
 * `/home` renders one of three dashboards depending on the account's data:
 * the welcome page (no orders yet), the dormant dashboard (nothing sold in the
 * last 30 days) or the active dashboard (recent sales). The branch logic is
 * unit-tested in `lib/home-dashboard.test.ts`; here we only prove the real page
 * resolves to a coherent one and that shared chrome is present.
 */
function dashboard(page: Page) {
  return {
    active: page.getByRole('heading', { name: /Buenos días/ }),
    dormant: page.getByRole('heading', { name: /Es momento de reactivar/ }),
    welcome: page.getByRole('heading', { name: /¡Gracias por probar Nenichat!/ }),
  };
}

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

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('renders exactly one of the three dashboards', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/home');

      const { active, dormant, welcome } = dashboard(page);
      const rendered = active.or(dormant).or(welcome);

      await expect(rendered).toBeVisible();

      // Exactly one branch may render — a stray second heading means the page
      // fell through and rendered two dashboards.
      const count =
        (await active.count()) + (await dormant.count()) + (await welcome.count());
      expect(count).toBe(1);
    });

    test('the dormant dashboard reports the inactivity and offers next actions', async ({
      page,
    }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/home');

      const { active, dormant } = dashboard(page);
      await expect(active.or(dormant)).toBeVisible();

      test.skip(
        (await dormant.count()) === 0,
        'The test account has recent orders, so it gets the active dashboard.',
      );

      await expect(dormant).toBeVisible();
      await expect(page.getByText(/Tu último pedido fue de \$/)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Reactiva tus ventas' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Tus numeros' })).toBeVisible();

      // The primary call to action for a dormant business.
      await expect(page.getByRole('link', { name: /Registrar venta/ })).toHaveAttribute(
        'href',
        '/orders/new',
      );
      await expect(page.getByRole('link', { name: /Ver historial/ })).toHaveAttribute(
        'href',
        '/orders',
      );
    });

    test('the active dashboard shows the summary and live sections', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      await page.goto('/home');

      const { active, dormant } = dashboard(page);
      await expect(active.or(dormant)).toBeVisible();

      test.skip(
        (await active.count()) === 0,
        'The test account has no orders in the last 30 days, so it gets the dormant dashboard.',
      );

      await expect(active).toBeVisible();
      for (const name of ['Ingresos Totales', 'Pedidos Totales', 'Pedidos Activos']) {
        await expect(page.getByText(name, { exact: true })).toBeVisible();
      }
      await expect(page.getByRole('heading', { name: 'Actividad en Vivo' })).toBeVisible();
    });
  });
});
