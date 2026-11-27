import { expect, test, type APIRequestContext } from '@playwright/test';

import { AUTH_FILE } from './support/auth';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

interface ApiOrder {
  order_number: number;
  contact_id: number | null;
}

interface ApiContact {
  id: number | null;
  phone_number: string | null;
  contact_name: string | null;
  pushname: string | null;
}

interface ContactFixture {
  contactId: number;
  name: string;
  phoneNumber: string | null;
  orderNumbers: number[];
}

async function pickContactWithOrders(request: APIRequestContext): Promise<ContactFixture | null> {
  const ordersResponse = await request.get('/api/orders?period=all');
  if (!ordersResponse.ok()) return null;

  const orders: ApiOrder[] = await ordersResponse.json();
  const ordersByContact = new Map<number, ApiOrder[]>();
  for (const order of orders) {
    if (order.contact_id === null) continue;
    const existing = ordersByContact.get(order.contact_id) ?? [];
    existing.push(order);
    ordersByContact.set(order.contact_id, existing);
  }

  const [entry] = [...ordersByContact.entries()].sort((a, b) => b[1].length - a[1].length);
  if (!entry) return null;

  const [contactId, contactOrders] = entry;
  const contactResponse = await request.get(`/api/contacts/${contactId}`);
  if (!contactResponse.ok()) return null;

  const contact: ApiContact = await contactResponse.json();

  return {
    contactId,
    name: contact.contact_name || contact.pushname || 'Nombre desconocido',
    phoneNumber: contact.phone_number,
    orderNumbers: contactOrders.map((order) => order.order_number),
  };
}

test.describe('/contacts/[id]', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/contacts/234');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByText('Ticket promedio')).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('loads the contact and its orders', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      const fixture = await pickContactWithOrders(page.request);
      test.skip(!fixture, 'This account has no order tied to an existing contact.');

      await page.goto(`/contacts/${fixture!.contactId}`);

      await expect(page).toHaveURL(new RegExp(`/contacts/${fixture!.contactId}$`));
      await expect(page.getByRole('heading', { name: fixture!.name })).toBeVisible();

      await expect(page.getByText('Pedidos', { exact: true })).toBeVisible();
      await expect(page.getByText('Total comprado')).toBeVisible();
      await expect(page.getByText('Cobrado')).toBeVisible();
      await expect(page.getByText('Deuda')).toBeVisible();

      await expect(page.getByText('Historial de pedidos')).toBeVisible();
      await expect(page.getByText('Pedidos por estado')).toBeVisible();
      await expect(page.getByText('Ticket promedio')).toBeVisible();

      if (fixture!.phoneNumber) {
        await expect(page.getByRole('link', { name: 'Ir al chat' })).toBeVisible();
      }

      // The summary tiles are all-time, so "Pedidos" is the reliable count here.
      const ordersTile = page
        .locator('div')
        .filter({ has: page.getByText('Pedidos', { exact: true }) })
        .filter({ has: page.getByText(String(fixture!.orderNumbers.length), { exact: true }) });
      await expect(ordersTile.first()).toBeVisible();

      // "Historial de pedidos" defaults to the current month, so it may legitimately
      // be empty; when it does have rows they must all belong to this contact.
      const orderHrefs = await page
        .locator('a[href^="/orders/"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
      expect(orderHrefs.every((href) => href && /^\/orders\/\d+$/.test(href))).toBe(true);

      const shownNumbers = orderHrefs.map((href) => Number(href!.replace('/orders/', '')));
      expect(shownNumbers.every((number) => fixture!.orderNumbers.includes(number))).toBe(true);
      await expect(page.locator('tbody tr')).toHaveCount(
        shownNumbers.length > 0 ? shownNumbers.length : 1,
      );
    });

    test('an unknown contact renders the not-found page', async ({ page }) => {
      const response = await page.goto('/contacts/999999999');

      expect(response?.status()).toBe(404);
      await expect(page.getByText('Ticket promedio')).toHaveCount(0);
    });
  });
});
