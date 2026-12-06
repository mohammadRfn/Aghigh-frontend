import { z } from 'zod';

import { api, data, page, search } from '@/shared/api/http';
export const image = z.object({
  id: z.uuid(),
  url: z.url(),
  path: z.string(),
  width: z.int().positive(),
  height: z.int().positive(),
  position: z.int(),
  alt: z.string(),
});
const basic = z.object({ id: z.uuid(), name: z.string(), slug: z.string() });
export const category = basic.extend({
  position: z.int(),
  get children() {
    return z.array(category);
  },
});
export const product = basic.extend({
  sku: z.string(),
  description: z.string().nullable(),
  price_minor: z.int().nonnegative(),
  currency: z.string().length(3),
  category: basic,
  primary_image: image.nullable(),
});
export type Product = z.infer<typeof product>;
export const detail = product.extend({ images: z.array(image) });
export const filters = z
  .object({
    q: z.string().trim().min(3).max(100).optional().catch(undefined),
    category: z.uuid().optional().catch(undefined),
    min_price: z.coerce.number().int().nonnegative().optional().catch(undefined),
    max_price: z.coerce.number().int().nonnegative().optional().catch(undefined),
    sort: z.enum(['newest', 'price_asc', 'price_desc']).catch('newest'),
  })
  .transform((v) =>
    v.min_price !== undefined && v.max_price !== undefined && v.min_price > v.max_price
      ? { ...v, max_price: v.min_price }
      : v,
  );
export const categories = () => api('/categories', data(z.array(category)));
export const getProduct = (id: string, signal?: AbortSignal) =>
  api('/products/' + encodeURIComponent(id), data(detail), { signal });
export const products = (
  f: z.output<typeof filters>,
  cursor: string | null,
  signal?: AbortSignal,
) => api('/products' + search({ ...f, cursor }), page(product), { signal });
export function flatten(nodes: z.infer<typeof category>[]): z.infer<typeof category>[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}
