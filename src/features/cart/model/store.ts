import { z } from 'zod';
import { create } from 'zustand';

import { type Product, product } from '@/features/catalog';
import { env } from '@/shared/config/env';
const line = z.object({ product, quantity: z.int().min(1).max(env.VITE_ORDER_MAX_QUANTITY) });
export type Line = z.infer<typeof line>;
const prefix = 'aghigh.cart.';
function read(id: string) {
  try {
    return z
      .array(line)
      .max(env.VITE_ORDER_MAX_ITEMS)
      .parse(JSON.parse(localStorage.getItem(prefix + id) ?? '[]'));
  } catch {
    return [];
  }
}
export const useCart = create<{ owner: string; lines: Line[] }>(() => ({
  owner: 'anon',
  lines: read('anon'),
}));
export function saveCart(lines: Line[]) {
  const { owner } = useCart.getState();
  localStorage.setItem(prefix + owner, JSON.stringify(lines));
  useCart.setState({ lines });
}
export function cartOwner(id: string) {
  if (useCart.getState().owner === id) return;
  const lines = read(id);
  const guest = id === 'anon' ? [] : read('anon');
  const overflow: Line[] = [];
  for (const entry of guest) {
    const match = lines.find((l) => l.product.id === entry.product.id);
    if (match) {
      const sum = match.quantity + entry.quantity;
      match.quantity = Math.min(env.VITE_ORDER_MAX_QUANTITY, sum);
      if (sum > match.quantity) overflow.push({ ...entry, quantity: sum - match.quantity });
    } else if (lines.length < env.VITE_ORDER_MAX_ITEMS) lines.push(entry);
    else overflow.push(entry);
  }
  useCart.setState({ owner: id, lines });
  saveCart(lines);
  if (id !== 'anon') localStorage.setItem(prefix + 'anon', JSON.stringify(overflow));
}
export function add(p: Product, quantity = 1) {
  const lines = useCart.getState().lines;
  const current = lines.find((l) => l.product.id === p.id);
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    (current?.quantity ?? 0) + quantity > env.VITE_ORDER_MAX_QUANTITY ||
    (!current && lines.length >= env.VITE_ORDER_MAX_ITEMS)
  )
    return false;
  saveCart(
    current
      ? lines.map((l) => (l === current ? { product: p, quantity: l.quantity + quantity } : l))
      : [...lines, { product: p, quantity }],
  );
  return true;
}
