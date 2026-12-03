import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
const id = '01900000-0000-7000-8000-000000000001',
  created_at = '2026-12-03T08:00:00Z';
const product = {
  id,
  name: 'Agate',
  sku: 'A1',
  slug: 'agate',
  description: null,
  price_minor: 120,
  currency: 'IRR',
  primary_image: null,
  category: { id, name: 'Stones', slug: 'stones' },
};
const order = {
  id,
  created_at,
  updated_at: created_at,
  expires_at: null,
  status: 'pending',
  version: 1,
  items: [
    {
      product_id: id,
      product_name: 'Agate',
      quantity: 1,
      currency: 'IRR',
      unit_price_minor: 120,
      line_total_minor: 120,
    },
  ],
  total_minor: 120,
  currency: 'IRR',
};
test('checkout keyboard submit, replay after reload, automatic payment and terminal polling', async ({
  page,
}) => {
  let submits = 0,
    reads = 0;
  const keys: string[] = [];
  await page.route('**/api/v1/**', async (r) => {
    const path = new URL(r.request().url()).pathname.replace('/api/v1', '');
    let body: unknown,
      status = 200;
    switch (path) {
      case '/auth/refresh':
        body = { access_token: 'fixture', token_type: 'Bearer', expires_in: 600 };
        break;
      case '/me':
        body = {
          data: {
            id,
            name: 'Buyer',
            email: 'qa@example.test',
            role: 'customer',
            email_verified: true,
          },
        };
        break;
      case '/presence':
        body = { data: { agents_online: false } };
        break;
      case '/conversations':
        body = { data: [], meta: { per_page: 20, next_cursor: null } };
        break;
      case '/products/agate':
      case '/products/' + id:
        body = { data: { ...product, images: [] } };
        break;
      case '/orders':
        submits++;
        keys.push(r.request().headers()['idempotency-key'] ?? '');
        if (submits === 1) {
          await r.abort('connectionreset');
          return;
        }
        status = 201;
        body = { data: order };
        break;
      case '/orders/' + id:
        reads++;
        body = { data: { ...order, status: reads === 1 ? 'reserved' : 'paid' } };
        break;
      default:
        status = 404;
        body = { type: 'not-found' };
    }
    await r.fulfill({ status, json: body });
  });
  await page.goto('/products/agate');
  await page.getByRole('button', { name: 'افزودن به سبد' }).click();
  await page.goto('/checkout');
  const button = page.getByRole('button', { name: 'ثبت سفارش', exact: true });
  await expect(button).toBeEnabled();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(
      (v) => v.id,
    ),
  ).toEqual([]);
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.reload();
  await expect(button).toBeEnabled();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/orders\//);
  await expect(page.locator('[aria-current=step]')).toContainText('پرداخت شده', { timeout: 15000 });
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  const settled = reads;
  await page.waitForTimeout(2300);
  expect(reads).toBe(settled);
});
test('catalog drops stale cursors on new search', async ({ page }) => {
  const requests: URL[] = [];
  await page.route('**/api/v1/**', async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/refresh')) {
      await r.fulfill({ status: 401, json: { type: 'unauthenticated' } });
      return;
    }
    if (u.pathname.endsWith('/categories')) {
      await r.fulfill({ json: { data: [] } });
      return;
    }
    requests.push(u);
    const cursor = u.searchParams.get('cursor');
    await r.fulfill({
      json: {
        data: cursor ? [] : [product],
        meta: { per_page: 20, next_cursor: cursor ? null : 'opaque.cursor' },
      },
    });
  });
  await page.goto('/products');
  await page.getByRole('textbox', { name: 'جستجوی محصولات' }).fill('Agate');
  await expect(page).toHaveURL(/q=Agate/);
  await expect
    .poll(() => requests.filter((u) => u.searchParams.get('q') === 'Agate').length)
    .toBeGreaterThan(0);
  expect(
    requests.find((u) => u.searchParams.get('q') === 'Agate')?.searchParams.has('cursor'),
  ).toBe(false);
});
