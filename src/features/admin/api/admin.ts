import { z } from 'zod';

import { person, role } from '@/features/auth';
import { detail, product } from '@/features/catalog';
import { api, data, page, search } from '@/shared/api/http';
export const status = z.enum(['draft', 'active', 'archived']);
const extra = { status, category_id: z.uuid() };
const full = detail.extend(extra);
export type AdminProduct = z.infer<typeof full>;
const stock = z.object({
  product_id: z.uuid(),
  initial: z.int(),
  available: z.int(),
  reserved: z.int(),
  sold: z.int(),
});
const slug = z
  .string()
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const imageInput = z.object({
  path: z
    .string()
    .max(500)
    .regex(/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .refine((s) => !s.includes('..')),
  width: z.int().min(1).max(20000),
  height: z.int().min(1).max(20000),
  position: z.int().min(0).max(1000000),
  alt: z.string().trim().min(1).max(250),
});
export const productInput = z.object({
  category_id: z.uuid(),
  sku: z
    .string()
    .max(80)
    .regex(/^[A-Z0-9][A-Z0-9._-]*$/),
  name: z.string().trim().min(1).max(200),
  slug,
  price_minor: z.int().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  description: z.string().max(20000),
  status,
  images: z
    .array(imageInput)
    .max(10)
    .refine((a) => new Set(a.map((i) => i.position)).size === a.length)
    .optional(),
});
const categoryInput = z.object({
  name: z.string().trim().min(1).max(160),
  slug,
  parent_id: z.uuid().nullable(),
  position: z.int().nonnegative(),
});
const auth = { auth: true } as const;
export const admin = {
  products: (q: string, s: string, category: string, cursor: string | null) =>
    api(
      '/admin/products' + search({ q, status: s, category, cursor }),
      page(product.extend(extra)),
      auth,
    ),
  product: (id: string) => api('/admin/products/' + id, data(full), auth),
  save: (id: string | undefined, body: z.input<typeof productInput>) =>
    api('/admin/products' + (id ? '/' + id : ''), data(full), {
      ...auth,
      method: id ? 'PATCH' : 'POST',
      body: productInput.parse(body),
    }),
  category: (id: string, body: z.input<typeof categoryInput>) =>
    api('/admin/categories' + (id ? '/' + id : ''), data(categoryInput.extend({ id: z.uuid() })), {
      ...auth,
      method: id ? 'PATCH' : 'POST',
      body: categoryInput.parse(body),
    }),
  stock: (id: string) => api('/admin/inventory/' + id, data(stock), auth),
  setStock: (id: string, quantity: number) =>
    api('/admin/inventory/' + id, data(stock), {
      ...auth,
      method: 'PUT',
      body: { quantity: z.int().nonnegative().parse(quantity) },
    }),
  users: (q: string, role: string, cursor: string | null) =>
    api('/admin/users' + search({ q, role, cursor }), page(person), auth),
  user: (id: string) => api('/users/' + id, data(person), auth),
  setRole: (id: string, r: string) =>
    api('/users/' + id + '/role', data(person), {
      ...auth,
      method: 'PATCH',
      body: { role: role.parse(r) },
    }),
};
