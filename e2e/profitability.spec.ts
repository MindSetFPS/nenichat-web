import { expect, test, type Page } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

/**
 * The page is a client component that loads everything from
 * `/api/analytics/profitability`, so the report is served from here and no
 * database or expense rows are involved.
 */
const report = {
  period: {
    startDate: '2026-02-01T00:00:00.000Z',
    endDate: '2026-02-28T23:59:59.999Z',
  },
  revenue: 1234.56,
  expenses: 234.56,
  profit: 1000,
  profitMargin: 81,
  expensesByCategory: [
    {
      category_id: 1,
      category_name: 'Insumos',
      category_color: '#ff0000',
      amount: 234.56,
      percentage: 100,
    },
  ],
  revenueByDay: [{ date: '2026-02-01T00:00:00.000Z', amount: 1234.56 }],
  expensesByDay: [{ date: '2026-02-01T00:00:00.000Z', amount: 234.56 }],
};

const API_URL = /\/api\/analytics\/profitability/;

async function mockProfitabilityApi(
  page: Page,
  response: unknown | ((url: URL) => unknown),
  requests: URL[] = [],
): Promise<URL[]> {
  await page.route(API_URL, (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    const body = typeof response === 'function' ? (response as (url: URL) => unknown)(url) : response;
    return route.fulfill({ json: body });
  });
  return requests;
}

function card(page: Page, title: string) {
  return page.locator('[data-slot="card"]').filter({ hasText: title });
}

test.describe('/profitability', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/profitability');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rentabilidad' })).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('loads the metrics and charts for the report', async ({ page }) => {
      const requests = await mockProfitabilityApi(page, report);

      await page.goto('/profitability');

      await expect(page.getByRole('heading', { name: 'Rentabilidad' })).toBeVisible();
      await expect(card(page, 'Ingresos Totales')).toContainText('$1234.56');

      // The request carries the date range the page defaults to. Reading the
      // latest one also tolerates dev-mode double-invoked effects.
      const initialRequest = requests.at(-1)!;
      expect(initialRequest.searchParams.get('start_date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(initialRequest.searchParams.get('end_date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      await expect(card(page, 'Gastos Totales')).toContainText('$234.56');
      await expect(card(page, 'Ganancia Neta')).toContainText('$1000.00');
      await expect(card(page, 'Margen de Ganancia')).toContainText('81.0%');

      await expect(page.getByText('Período de Análisis')).toBeVisible();
      await expect(page.getByText('Ingresos vs Gastos')).toBeVisible();
      await expect(page.getByText('Gastos por Categoría')).toBeVisible();
      await expect(page.getByText('Análisis Adicional')).toBeVisible();

      const breakdown = card(page, 'Gastos por Categoría');
      await expect(breakdown).toContainText('Insumos');
      await expect(breakdown).toContainText('$234.56');
      await expect(breakdown).toContainText('100.0%');
    });

    test('refetches when the date range changes', async ({ page }) => {
      const requests = await mockProfitabilityApi(page, (url: URL) => {
        const isFebruary = url.searchParams.get('start_date') === '2026-02-01';
        return isFebruary
          ? { ...report, revenue: 500, profit: 500 - report.expenses, profitMargin: 0 }
          : report;
      });

      await page.goto('/profitability');
      await expect(card(page, 'Ingresos Totales')).toContainText('$1234.56');

      await page.getByLabel('Fecha Inicio').fill('2026-02-01');

      await expect(card(page, 'Ingresos Totales')).toContainText('$500.00');
      const lastRequest = requests.at(-1)!;
      expect(lastRequest.searchParams.get('start_date')).toBe('2026-02-01');
    });

    test('shows an empty state when there are no expenses', async ({ page }) => {
      await mockProfitabilityApi(page, {
        ...report,
        expenses: 0,
        profit: report.revenue,
        profitMargin: 100,
        expensesByCategory: [],
        expensesByDay: [],
      });

      await page.goto('/profitability');

      await expect(page.getByText('No hay gastos registrados en este período')).toBeVisible();
    });

    test('derives the analysis ratio and break-even from the report', async ({ page }) => {
      await mockProfitabilityApi(page, report);

      await page.goto('/profitability');

      // 234.56 / 1234.56 * 100 = 18.9999… → rendered with one decimal.
      const analysis = card(page, 'Análisis Adicional');
      await expect(analysis).toContainText('Ratio Gastos/Ingresos');
      await expect(analysis).toContainText('19.0%');
      // Break-even is the expense total, i.e. the revenue needed to cover it.
      await expect(analysis).toContainText('Punto de Equilibrio');
      await expect(analysis).toContainText('$234.56');
      await expect(analysis).toContainText('Ingresos necesarios para cubrir gastos');
    });

    test('labels a negative result as a loss', async ({ page }) => {
      await mockProfitabilityApi(page, {
        ...report,
        revenue: 100,
        expenses: 250,
        profit: -150,
        profitMargin: -150,
      });

      await page.goto('/profitability');

      await expect(card(page, 'Pérdida Neta')).toContainText('$150.00');
      await expect(card(page, 'Pérdida Neta')).toContainText('Ingresos - Gastos');
      // The "Rentable / No rentable" caption belongs to the margin card.
      await expect(card(page, 'Margen de Ganancia')).toContainText('No rentable');
      await expect(page.getByText('Ganancia Neta')).toHaveCount(0);
    });

    test('defaults the date range to the current month', async ({ page }) => {
      const now = new Date();
      const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const asInput = (date: Date) => {
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${date.getFullYear()}-${month}-${day}`;
      };

      await mockProfitabilityApi(page, report);

      await page.goto('/profitability');

      await expect(page.getByLabel('Fecha Inicio')).toHaveValue(asInput(firstOfMonth));
      await expect(page.getByLabel('Fecha Fin')).toHaveValue(asInput(lastOfMonth));
    });

    test('links to the new expense form', async ({ page }) => {
      await mockProfitabilityApi(page, report);

      await page.goto('/profitability');

      const registerExpense = page.getByRole('link', { name: /Registrar gasto/ });
      await expect(registerExpense).toHaveAttribute('href', '/expenses/new');
    });

    test('shows a loading indicator while the report is in flight', async ({ page }) => {
      // Hold the response open until the spinner has been asserted. A timer here
      // would race `slowMo` in the Playwright config, which delays every action.
      let releaseResponse!: () => void;
      const held = new Promise<void>((resolve) => {
        releaseResponse = resolve;
      });

      await page.route(API_URL, async (route) => {
        await held;
        return route.fulfill({ json: report });
      });

      await page.goto('/profitability');

      await expect(page.locator('svg.animate-spin')).toBeVisible();
      await expect(card(page, 'Ingresos Totales')).toHaveCount(0);

      releaseResponse();

      await expect(card(page, 'Ingresos Totales')).toContainText('$1234.56');
      await expect(page.locator('svg.animate-spin')).toHaveCount(0);
    });

    test('shows the failure state when the report cannot be loaded', async ({ page }) => {
      // Abort so the page's catch runs instead of trying to render an error body.
      await page.route(API_URL, (route) => route.abort());

      await page.goto('/profitability');

      await expect(page.getByText('No se pudo cargar el reporte de rentabilidad')).toBeVisible();
      await expect(page.getByText('Ingresos Totales')).toHaveCount(0);
    });
  });
});
