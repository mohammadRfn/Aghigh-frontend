import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
test.describe('public store', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      await route.fulfill({
        status: path.endsWith('/refresh') ? 401 : 200,
        json: path.endsWith('/refresh')
          ? { type: 'unauthenticated' }
          : path.endsWith('/categories')
            ? { data: [] }
            : { data: [], meta: { next_cursor: null, per_page: 20 } },
      });
    });
  });
  test('Persian catalog, language preference, keyboard command palette and empty result', async ({
    page,
  }) => {
    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'فهرست محصولات' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', { name: 'زبان', exact: true }).click();
    await expect(page.getByText('No products match these filters.')).toBeVisible();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { name: 'Product catalog' })).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(audit.violations.map((v) => v.id)).toEqual([]);
  });
  test('protects checkout and preserves the return path', async ({ page }) => {
    await page.goto('/checkout');
    await expect(page).toHaveURL(/login.*redirect/);
    await expect(page.getByLabel('ایمیل', { exact: true })).toBeVisible();
  });
});
test.describe('deployed API', () => {
  test.skip(
    !process.env.E2E_API_URL ||
      !process.env.E2E_CUSTOMER_EMAIL ||
      !process.env.E2E_CUSTOMER_PASSWORD,
    'Supply an API URL and a verified customer account',
  );
  test('two tabs share the session and logout', async ({ page, context }) => {
    await page.goto('/login');
    await page.getByLabel('ایمیل', { exact: true }).fill(process.env.E2E_CUSTOMER_EMAIL ?? '');
    await page
      .getByLabel('رمز عبور', { exact: true })
      .fill(process.env.E2E_CUSTOMER_PASSWORD ?? '');
    await page.getByRole('button', { name: 'ورود', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    const second = await context.newPage();
    await second.goto('/account');
    await expect(second.getByRole('button', { name: 'خروج از حساب' })).toBeVisible();
    await page.goto('/account');
    await second.getByRole('button', { name: 'خروج از حساب' }).click();
    await expect(page).toHaveURL(/login/);
  });
});

test('two visible tabs serialize refresh and broadcast logout', async ({ context, page }) => {
  let active = 0,
    max = 0,
    rotations = 0,
    revoked = false;
  await context.route('**/api/v1/**', async (route) => {
    const endpoint = new URL(route.request().url()).pathname;
    if (endpoint.endsWith('/auth/logout')) {
      revoked = true;
      await route.fulfill({ json: { message: 'Signed out' } });
      return;
    }
    if (endpoint.endsWith('/auth/refresh')) {
      active++;
      max = Math.max(max, active);
      rotations++;
      await new Promise<void>((r) => setTimeout(r, 80));
      active--;
      await route.fulfill(
        revoked
          ? { status: 401, json: { type: 'unauthenticated' } }
          : {
              json: {
                access_token: 'session-' + String(rotations),
                expires_in: 900,
                token_type: 'Bearer',
              },
            },
      );
      return;
    }
    await route.fulfill({
      json: {
        data: {
          id: '01900000-0000-7000-8000-000000000001',
          name: 'QA',
          email: 'qa@example.test',
          role: 'admin',
          email_verified: true,
        },
      },
    });
  });
  const second = await context.newPage();
  await Promise.all([page.goto('/account'), second.goto('/account')]);
  await expect(page.getByRole('heading', { name: 'QA' })).toBeVisible();
  await expect(second.getByRole('heading', { name: 'QA' })).toBeVisible();
  expect(max).toBe(1);
  expect(
    await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage)),
  ).not.toContain('session-');
  await second.getByRole('button', { name: 'خروج از حساب' }).click();
  await expect(page).toHaveURL(/login/);
  await second.close();
});
