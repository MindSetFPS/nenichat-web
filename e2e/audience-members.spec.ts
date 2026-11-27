import { expect, test, type Page } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const AUDIENCE_ID = 4242;

const audience = {
  id: AUDIENCE_ID,
  name: 'Clientes CDMX',
  description: 'Compradores de la Ciudad de México',
  created_at: '2026-01-01T00:00:00.000Z',
};

const members = [
  {
    id: 1,
    business_id: 1,
    phone_number_id: 1,
    phone_number: '5215555550001',
    lid: null,
    username: null,
    pushname: 'Ana',
    contact_name: 'Ana López',
    is_user: false,
    is_hidden: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    business_id: 1,
    phone_number_id: 2,
    phone_number: '5215555550002',
    lid: '123456789012345@lid',
    username: 'beto',
    pushname: null,
    contact_name: null,
    is_user: false,
    is_hidden: false,
    created_at: '2026-01-02T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
  },
];

/**
 * The page is a client component that loads everything through the audience
 * APIs, so the fixtures are served from here. Creating an audience for real is
 * blocked by an RLS policy on the `audiences` table, which would otherwise make
 * this page unreachable for the test account.
 */
async function mockAudienceApi(page: Page, editRequests: unknown[] = []) {
  // The page refetches the audience after a successful edit, so the mock keeps
  // the latest values; otherwise the header would still show the old name.
  let current = { ...audience };

  await page.route(`**/api/audiences/${AUDIENCE_ID}`, (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: current });
    }
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { name: string; description: string };
      editRequests.push(body);
      current = { ...current, ...body };
      return route.fulfill({ json: current });
    }
    return route.fallback();
  });

  await page.route(`**/api/audiences/${AUDIENCE_ID}/members`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: members })
      : route.fulfill({ json: { message: 'Audience members updated successfully' } }),
  );

  await page.route(`**/api/audiences/${AUDIENCE_ID}/available-contacts`, (route) =>
    route.fulfill({ json: [] }),
  );
}

test.describe('/audiences/members/[id]', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto(`/audiences/members/${AUDIENCE_ID}`);

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('loads the audience and its members', async ({ page }) => {
      await mockAudienceApi(page);
      await page.goto(`/audiences/members/${AUDIENCE_ID}`);

      await expect(page.getByRole('heading', { name: 'Miembros de Clientes CDMX' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cambiar miembros' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Editar audiencia' })).toBeVisible();

      const rows = page.locator('tbody tr');
      await expect(rows).toHaveCount(members.length);
      await expect(rows.nth(0)).toContainText('Ana López');
      await expect(rows.nth(1)).toContainText('beto');
    });

    test('the edit dialog shows the audience data and saves the edited values', async ({ page }) => {
      const edits: unknown[] = [];
      await mockAudienceApi(page, edits);

      await page.goto(`/audiences/members/${AUDIENCE_ID}`);
      await expect(page.getByRole('heading', { name: 'Miembros de Clientes CDMX' })).toBeVisible();

      await page.getByRole('button', { name: 'Editar audiencia' }).click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('heading', { name: 'Edit Audience' })).toBeVisible();
      await expect(
        dialog.getByText("Make changes to your audience here. Click save when you're done."),
      ).toBeVisible();
      await expect(dialog.getByLabel('Name')).toHaveValue('Clientes CDMX');
      await expect(dialog.getByLabel('Description')).toHaveValue(
        'Compradores de la Ciudad de México',
      );

      await dialog.getByLabel('Name').fill('Clientes GDL');
      await dialog.getByRole('button', { name: 'Save changes' }).click();

      await expect(dialog).toHaveCount(0);
      expect(edits).toEqual([
        { name: 'Clientes GDL', description: 'Compradores de la Ciudad de México' },
      ]);
      await expect(page.getByRole('heading', { name: 'Miembros de Clientes GDL' })).toBeVisible();
    });
  });
});
