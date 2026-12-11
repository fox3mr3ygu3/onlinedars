import { expect, test } from '@playwright/test';
import { authBody, json, student } from './helpers';

test.describe('auth pages @smoke', () => {
  test('login validates, shows API errors and redirects to ?next', async ({ page }) => {
    // The cabinet page we land on calls the API too: answer those calls so a failing request can't
    // sign the session out (and clear od_role) before the cookie is checked.
    await page.route('**/api/v1/**', (r) => json(r, 200, []));
    await page.route('**/api/v1/auth/me', (r) => json(r, 200, student));
    await page.route('**/api/v1/auth/refresh', (r) => json(r, 200, authBody));
    let attempts = 0;
    await page.route('**/api/v1/auth/login', (r) => {
      attempts++;
      return attempts === 1
        ? json(r, 401, { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'x' })
        : json(r, 200, authBody);
    });
    await page.goto('/login?next=/cabinet/requests');
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Login', { exact: true }).fill('ali valiyev');
    await page.getByRole('button', { name: 'Kirish' }).click();
    await expect(page.getByText("Loginni to'g'ri kiriting")).toBeVisible();

    await page.getByLabel('Login', { exact: true }).fill('ali.valiyev');
    await page.getByLabel('Parol', { exact: true }).fill('wrongpass1');
    await page.getByRole('button', { name: 'Kirish' }).click();
    await expect(page.locator('form [role=alert]')).toContainText("Login yoki parol noto'g'ri");

    await page.getByRole('button', { name: 'Kirish' }).click();
    await expect(page).toHaveURL(/\/cabinet\/requests$/);
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === 'od_role')?.value).toBe('STUDENT');
  });

  test('there is no sign-up page: /register redirects to login', async ({ page }) => {
    await page.goto('/register');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('no-account-hint')).toContainText('administrator');
  });

  test('protected pages send signed-out users to login', async ({ page }) => {
    await page.goto('/cabinet');
    await expect(page).toHaveURL(/\/login\?next=%2Fcabinet$/);
    await page.goto('/cabinet/requests');
    await expect(page).toHaveURL(/\/login\?next=%2Fcabinet%2Frequests$/);
  });
});
