import { z } from 'zod';

import type { Line } from '@/features/cart';
export function payload(lines: Line[]) {
  return lines
    .map((l) => ({ product_id: l.product.id, quantity: l.quantity }))
    .sort((a, b) => a.product_id.localeCompare(b.product_id));
}
export async function checkoutKey(owner: string, items: ReturnType<typeof payload>) {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(items))),
  );
  const hash = Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('');
  const slot = 'aghigh.checkout.' + owner;
  let saved: unknown;
  try {
    saved = JSON.parse(sessionStorage.getItem(slot) ?? 'null');
  } catch {
    saved = null;
  }
  const parsed = z.object({ hash: z.string(), key: z.uuid() }).safeParse(saved);
  if (parsed.success && parsed.data.hash === hash) return parsed.data.key;
  const key = crypto.randomUUID();
  sessionStorage.setItem(slot, JSON.stringify({ key, hash }));
  return key;
}
export function forgetKey(owner: string) {
  sessionStorage.removeItem('aghigh.checkout.' + owner);
}
const snapshots = z.record(
  z.string(),
  z.object({ name: z.string(), slug: z.string(), image: z.string().nullable() }),
);
export function readSnapshots() {
  try {
    return snapshots.parse(JSON.parse(localStorage.getItem('aghigh.orderSnapshots') ?? '{}'));
  } catch {
    return {};
  }
}
export function remember(lines: Line[]) {
  const entries = Object.entries(readSnapshots()).filter(
    ([id]) => !lines.some((l) => l.product.id === id),
  );
  localStorage.setItem(
    'aghigh.orderSnapshots',
    JSON.stringify(
      Object.fromEntries(
        [
          ...entries,
          ...lines.map((l) => [
            l.product.id,
            {
              name: l.product.name,
              slug: l.product.slug,
              image: l.product.primary_image?.url ?? null,
            },
          ]),
        ].slice(-200),
      ),
    ),
  );
}
