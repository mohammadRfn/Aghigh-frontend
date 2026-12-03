import { z } from 'zod';

import { api, data, page, search } from '@/shared/api/http';
export const statuses = z.enum([
  'pending',
  'reserved',
  'paid',
  'fulfilled',
  'expired',
  'cancelled',
]);
export const order = z.object({
  id: z.uuid(),
  status: statuses,
  total_minor: z.int(),
  currency: z.string(),
  version: z.int(),
  items: z.array(
    z.object({
      product_id: z.uuid(),
      product_name: z.string().nullish(),
      quantity: z.int(),
      unit_price_minor: z.int(),
      line_total_minor: z.int(),
      currency: z.string(),
    }),
  ),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  expires_at: z.iso.datetime().nullable(),
});
export type Order = z.infer<typeof order>;
export const one = (id: string, signal?: AbortSignal) =>
  api('/orders/' + encodeURIComponent(id), data(order), { auth: true, signal });
export const list = (status: string, cursor: string | null, signal?: AbortSignal) =>
  api('/orders' + search({ status, cursor }), page(order), { auth: true, signal });
export const cancel = (id: string) =>
  api('/orders/' + encodeURIComponent(id) + '/cancel', data(order), { auth: true, method: 'POST' });
export const place = (items: { product_id: string; quantity: number }[], key: string) =>
  api('/orders', data(order), { auth: true, method: 'POST', body: { items }, key });
export const cancellable = (status: Order['status']) =>
  status === 'pending' || status === 'reserved';
export const poll = (status: Order['status'], elapsed: number) =>
  cancellable(status) ? (elapsed < 30000 ? 2000 : elapsed < 120000 ? 5000 : 15000) : false;
