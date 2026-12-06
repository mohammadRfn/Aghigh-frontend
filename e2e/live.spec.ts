import { expect, type Page, test } from '@playwright/test';
import { z } from 'zod';
const env = process.env;
async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('ایمیل', { exact: true }).fill(email);
  await page.getByLabel('رمز عبور', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'ورود', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}
test('register, verify through Mailpit and place an automatically paid order', async ({
  page,
  request,
}) => {
  test.skip(
    !env.E2E_API_URL || !env.E2E_MAILPIT_URL || !env.E2E_PRODUCT_SLUG,
    'Requires Mailpit and a stocked fixture product',
  );
  test.setTimeout(180000);
  const email = 'web-' + crypto.randomUUID() + '@example.test',
    password = crypto.randomUUID() + 'aA!';
  await page.goto('/register');
  await page.getByLabel('نام', { exact: true }).fill('Aghigh Web QA');
  await page.getByLabel('ایمیل', { exact: true }).fill(email);
  await page.getByLabel('رمز عبور', { exact: true }).fill(password);
  await page.getByLabel('تکرار رمز عبور', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'ساخت حساب' }).click();
  await expect(page).toHaveURL(/check-email/);
  let mailId = '';
  await expect
    .poll(
      async () => {
        const inbox = await request.get((env.E2E_MAILPIT_URL ?? '') + '/api/v1/search', {
          params: { query: 'to:' + email },
        });
        const records = z
          .object({ messages: z.array(z.object({ ID: z.string() })) })
          .parse(await inbox.json());
        mailId = records.messages[0]?.ID ?? '';
        return mailId;
      },
      { timeout: 60000 },
    )
    .not.toBe('');
  const mail = z
    .object({ Text: z.string(), HTML: z.string() })
    .parse(
      await (await request.get((env.E2E_MAILPIT_URL ?? '') + '/api/v1/message/' + mailId)).json(),
    );
  const link = (mail.Text + ' ' + mail.HTML)
    .match(/https?:\/\/[^\s<>"']+\/auth\/email\/verify\/[^\s<>"']+/)?.[0]
    ?.replaceAll('&amp;', '&');
  if (!link || new URL(link).origin !== new URL(env.E2E_API_URL ?? '').origin)
    throw Error('Expected a verification URL on the test API origin');
  await page.goto(link);
  await login(page, email, password);
  await page.goto('/products/' + encodeURIComponent(env.E2E_PRODUCT_SLUG ?? ''));
  await page.getByRole('button', { name: 'افزودن به سبد' }).click();
  await page.goto('/checkout');
  await page.getByRole('button', { name: 'ثبت سفارش', exact: true }).click();
  await expect(page).toHaveURL(/orders\/[a-f0-9-]+/);
  await expect(page.locator('[aria-current=step]')).toContainText(/پرداخت شده|تحویل شده/, {
    timeout: 90000,
  });
});
test('customer and assigned agent exchange plain-text messages', async ({ browser, baseURL }) => {
  test.skip(
    !env.E2E_API_URL ||
      !env.E2E_CUSTOMER_EMAIL ||
      !env.E2E_CUSTOMER_PASSWORD ||
      !env.E2E_AGENT_EMAIL ||
      !env.E2E_AGENT_PASSWORD,
    'Requires isolated customer and agent accounts and an empty waiting queue',
  );
  const customer = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:5173' }),
    agent = await browser.newContext({ baseURL: baseURL ?? 'http://localhost:5173' });
  try {
    const a = await agent.newPage(),
      c = await customer.newPage();
    await login(c, env.E2E_CUSTOMER_EMAIL ?? '', env.E2E_CUSTOMER_PASSWORD ?? '');
    await c.getByRole('button', { name: 'باز کردن پشتیبانی' }).click();
    await c.getByRole('button', { name: 'شروع گفتگو' }).click();
    const text = 'QA ' + crypto.randomUUID();
    await c.getByLabel('پیام', { exact: true }).fill(text);
    await c.getByLabel('پیام', { exact: true }).press('Enter');
    await login(a, env.E2E_AGENT_EMAIL ?? '', env.E2E_AGENT_PASSWORD ?? '');
    await a.goto('/support');
    await a.getByRole('button', { name: 'دریافت گفتگوی بعدی' }).click();
    await expect(a.getByText(text, { exact: true })).toBeVisible();
    await a.getByLabel('پیام', { exact: true }).fill('Reply ' + text);
    await a.getByLabel('پیام', { exact: true }).press('Control+Enter');
    await expect(c.getByText('Reply ' + text)).toBeVisible({ timeout: 20000 });
    await a.getByRole('button', { name: 'بستن گفتگو' }).click();
    await a.getByRole('button', { name: 'تایید', exact: true }).click();
  } finally {
    await customer.close();
    await agent.close();
  }
});
test('admin creates a draft product and allocates inventory', async ({ page }) => {
  test.skip(
    !env.E2E_API_URL || !env.E2E_ADMIN_EMAIL || !env.E2E_ADMIN_PASSWORD || !env.E2E_CATEGORY_ID,
    'Requires an admin account and an existing category',
  );
  await login(page, env.E2E_ADMIN_EMAIL ?? '', env.E2E_ADMIN_PASSWORD ?? '');
  await page.goto('/admin/products/new');
  const name = 'QA ' + crypto.randomUUID();
  await page.getByLabel('نام', { exact: true }).fill(name);
  await page.getByLabel('SKU', { exact: true }).fill(name.toUpperCase().replace(' ', '-'));
  await page.getByLabel('دسته بندی', { exact: true }).selectOption(env.E2E_CATEGORY_ID ?? '');
  await page.getByLabel('قیمت به واحد پایه', { exact: true }).fill('10000');
  const response = page.waitForResponse(
    (r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/admin/products'),
  );
  await page.getByRole('button', { name: 'ذخیره محصول' }).click();
  const id = z.object({ data: z.object({ id: z.uuid() }) }).parse(await (await response).json())
    .data.id;
  await page.goto('/admin/inventory');
  await page.getByLabel('نام یا شناسه محصول').fill(id);
  await page.getByLabel('تعیین تعداد کل').fill('12');
  await page.getByRole('button', { name: 'تغییر موجودی' }).click();
  await page.getByRole('button', { name: 'تایید', exact: true }).click();
  await expect(page.getByText('available · 12')).toBeVisible();
});
