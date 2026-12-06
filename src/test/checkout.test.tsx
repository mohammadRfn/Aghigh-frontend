import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

import { useCart } from '@/features/cart';
import { Bag } from '@/features/cart/ui/Bag';
import { env } from '@/shared/config/env';
const id = '01900000-0000-7000-8000-000000000002';
const product = {
  id,
  name: 'Agate',
  slug: 'agate',
  currency: 'IRR',
  price_minor: 120,
  description: null,
  sku: 'AG',
  primary_image: null,
  category: { id, name: 'Stones', slug: 'stones' },
};
const base = env.VITE_API_URL,
  server = setupServer(
    http.get(base + '/products/' + id, () =>
      HttpResponse.json({ data: { ...product, images: [] } }),
    ),
  );
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
beforeEach(() => {
  sessionStorage.clear();
  useCart.setState({ owner: id, lines: [{ product, quantity: 2 }] });
});
function mount() {
  const root = createRootRoute();
  const review = createRoute({
    getParentRoute: () => root,
    path: '/checkout',
    component: () => <Bag checkout />,
  });
  const router = createRouter({
    routeTree: root.addChildren([review]),
    history: createMemoryHistory({ initialEntries: ['/checkout'] }),
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
it('uses the same key after a network failure, flags a stock conflict and sends no prices', async () => {
  const keys: string[] = [],
    bodies: unknown[] = [];
  server.use(
    http.post(base + '/orders', async ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key') ?? '');
      bodies.push(await request.json());
      return keys.length === 1
        ? HttpResponse.error()
        : HttpResponse.json(
            { type: 'https://api/problems/out-of-stock', product_ids: [id] },
            { status: 409 },
          );
    }),
  );
  mount();
  const place = await screen.findByRole('button', { name: 'ثبت سفارش' });
  await waitFor(() => {
    expect(place).toBeEnabled();
  });
  await userEvent.click(place);
  await screen.findByRole('alert');
  await userEvent.click(place);
  expect(await screen.findByText('موجودی کافی نیست')).toBeVisible();
  expect(keys[0]).toMatch(/^[a-f0-9-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
  expect(bodies).toEqual(Array(2).fill({ items: [{ product_id: id, quantity: 2 }] }));
  expect(place).toBeDisabled();
});
it('requires acknowledgement when server price changes', async () => {
  server.use(
    http.get(base + '/products/' + id, () =>
      HttpResponse.json({ data: { ...product, price_minor: 130, images: [] } }),
    ),
  );
  mount();
  const acknowledge = await screen.findByRole('button', { name: 'پذیرش تغییرات' });
  const place = screen.getByRole('button', { name: 'ثبت سفارش' });
  expect(place).toBeDisabled();
  await userEvent.click(acknowledge);
  expect(place).toBeEnabled();
});
