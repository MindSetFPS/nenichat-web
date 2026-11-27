import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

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

interface ChatFixture {
  jid: string;
  name: string;
  orderNumbers: number[];
}

/**
 * Finds a contact that has at least one order and a phone number, because the
 * chat page only resolves orders through a contact it can look up by phone.
 * Returns the same JID shape the "Ir al chat" button uses.
 */
async function pickContactWithOrders(request: APIRequestContext): Promise<ChatFixture | null> {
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

  const candidates = [...ordersByContact.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 5);

  for (const [contactId, contactOrders] of candidates) {
    const contactResponse = await request.get(`/api/contacts/${contactId}`);
    if (!contactResponse.ok()) continue;

    const contact: ApiContact = await contactResponse.json();
    if (!contact.phone_number) continue;

    return {
      jid: `${contact.phone_number}@s.whatsapp.net`,
      name: contact.contact_name || contact.pushname || contact.phone_number,
      orderNumbers: contactOrders.map((order) => order.order_number),
    };
  }

  return null;
}

async function isWhatsAppDisconnected(page: Page): Promise<boolean> {
  return (await page.getByRole('heading', { name: 'Sin conexion a WhatsApp.' }).count()) > 0;
}

test.describe('/chats/[id]', () => {
  test('a logged-out visitor cannot see it', async ({ page }) => {
    await page.goto('/chats/5219999054193@s.whatsapp.net');

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();
    await expect(page.getByPlaceholder('Type a message...')).toHaveCount(0);
  });

  test.describe('signed in', () => {
    test.use({ storageState: AUTH_FILE });

    test('loads the chat and shows every order for the contact', async ({ page }) => {
      test.skip(
        !email || !password,
        'Set E2E_EMAIL and E2E_PASSWORD (an account with a business) in .env.test.',
      );

      const fixture = await pickContactWithOrders(page.request);
      test.skip(
        !fixture,
        'This account has no order tied to a contact with a phone number, so there is no order to load.',
      );

      await page.goto(`/chats/${encodeURIComponent(fixture!.jid)}`);

      test.skip(
        await isWhatsAppDisconnected(page),
        'The browser tests need a connected WhatsApp container: without one the chats layout renders the connect screen instead of the chat.',
      );

      await expect(page).toHaveURL(new RegExp(`/chats/${encodeURIComponent(fixture!.jid)}$`));
      await expect(page.getByPlaceholder('Type a message...')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: fixture!.name })).toBeVisible();

      const orderLinks = page.locator('a[href^="/orders/"]');
      await expect(orderLinks).toHaveCount(fixture!.orderNumbers.length);

      const renderedHrefs = await orderLinks.evaluateAll((links) =>
        links.map((link) => link.getAttribute('href')),
      );
      expect(new Set(renderedHrefs)).toEqual(
        new Set(fixture!.orderNumbers.map((orderNumber) => `/orders/${orderNumber}`)),
      );
    });
  });
});
