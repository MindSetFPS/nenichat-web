import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test('anonymous visitor is redirected to login and can sign in', async ({ page }) => {
  test.skip(
    !email || !password,
    'Set E2E_EMAIL and E2E_PASSWORD (e.g. in .env.test) to run this test.',
  );

  await page.goto('/home');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('¡Bienvenido de nuevo!')).toBeVisible();

  await page.getByLabel('Correo electrónico').fill(email!);
  await page.getByLabel('Contraseña').fill(password!);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();

  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByLabel('Correo electrónico')).toHaveCount(0);
});
