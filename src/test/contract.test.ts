import fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';

import { add, cartOwner, saveCart, useCart } from '@/features/cart';
import { filters, type Product } from '@/features/catalog';
import type { Message } from '@/features/chat/api/chat';
import { fill, hasGap, mergeMessages, reconnectDelay } from '@/features/chat/reconnect';
import { cancellable, checkoutKey, forgetKey, payload, poll } from '@/features/orders';
import { parseProblem } from '@/shared/api/http';
import { formatMoney } from '@/shared/lib/money';
import { relativeRedirect } from '@/shared/lib/redirect';
const id = '01900000-0000-7000-8000-000000000001';
const product: Product = {
  id,
  name: 'Ring',
  sku: 'R1',
  slug: 'ring',
  category: { id, name: 'Stone', slug: 'stone' },
  description: null,
  primary_image: null,
  price_minor: 21,
  currency: 'IRR',
};
const msg = (seq: number): Message => ({
  id,
  conversation_id: id,
  seq,
  client_message_id: 'client_' + String(seq),
  sender_id: id,
  sender_role: 'customer',
  body: 'hello ' + String(seq),
  created_at: '2026-01-01T00:00:00Z',
});
describe('API invariants', () => {
  it('preserves large integers and fractional toman', () => {
    expect(formatMoney(9007199254740991n, 'IRR', 'en', 'toman')).toBe(
      '900,719,925,474,099.1 toman',
    );
    expect(formatMoney(21, 'IRR', 'en')).toBe('21 IRR');
    expect(formatMoney(105, 'USD', 'en')).toBe('1.05 USD');
    expect(() => formatMoney(1.1, 'IRR', 'en')).toThrow();
  });
  it.each([
    '//evil.example',
    '/\\evil.example',
    'https://evil.example',
    '/\n/evil',
    'javascript:alert(1)',
  ])('rejects external redirect %s', (v) => {
    expect(relativeRedirect(v)).toBe('/');
  });
  it('retains relative search and fragment', () => {
    expect(relativeRedirect('/cart?a=1#x')).toBe('/cart?a=1#x');
  });
  it('parses URI types, response IDs, retry date and redacts server diagnostics', () => {
    const e = parseProblem(
      new Response(null, {
        status: 503,
        headers: { 'X-Request-Id': 'server', 'Retry-After': '4' },
      }),
      { type: 'https://api/problems/rate-limit-unavailable', detail: 'private database detail' },
      'client',
    );
    expect(e).toMatchObject({
      slug: 'rate-limit-unavailable',
      requestId: 'server',
      detail: '',
      retryAfter: 4,
    });
  });
  it('normalizes filter bounds', () => {
    expect(filters.parse({ min_price: '3', max_price: '1', q: ' a ' })).toMatchObject({
      min_price: 3,
      max_price: 3,
      q: undefined,
    });
  });
  it('keeps checkout keys across reloads until items change or succeed', async () => {
    const items = payload([{ product, quantity: 1 }]);
    expect(Object.keys(items[0] ?? {}).sort()).toEqual(['product_id', 'quantity']);
    const key = await checkoutKey(id, items);
    expect(await checkoutKey(id, items)).toBe(key);
    expect(await checkoutKey(id, [{ product_id: id, quantity: 2 }])).not.toBe(key);
    forgetKey(id);
    expect(await checkoutKey(id, items)).not.toBe(key);
  });
  it('polls until saga settlement', () => {
    expect([0, 30000, 120000].map((ms) => poll('reserved', ms))).toEqual([2000, 5000, 15000]);
    for (const s of ['paid', 'fulfilled', 'expired', 'cancelled'] as const) {
      expect(poll(s, 0)).toBe(false);
      expect(cancellable(s)).toBe(false);
    }
  });
});
describe('cart ownership', () => {
  beforeEach(() => {
    localStorage.clear();
    useCart.setState({ owner: 'anon', lines: [] });
  });
  it('merges guest quantities and isolates account carts', () => {
    add(product, 4);
    cartOwner(id);
    expect(useCart.getState().lines[0]?.quantity).toBe(4);
    expect(add(product, 7)).toBe(false);
    cartOwner('anon');
    expect(useCart.getState().lines).toEqual([]);
    cartOwner(id);
    expect(useCart.getState().lines).toHaveLength(1);
    saveCart([]);
  });
});
describe('chat recovery', () => {
  it('merges duplicates independent of delivery order', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 500 })), (seqs) => {
        const a = seqs.map(msg),
          expected = [...new Set(seqs)].sort((a, b) => a - b);
        expect(mergeMessages(a, a.toReversed(), a).map((m) => m.seq)).toEqual(expected);
        expect(mergeMessages(a.toReversed())).toEqual(mergeMessages(a));
      }),
    );
  });
  it('detects missing sequence numbers', () => {
    fc.assert(
      fc.property(fc.nat(9999), fc.nat(200), (last, delta) => {
        expect(hasGap(last, last + delta)).toBe(delta > 1);
      }),
    );
  });
  it('classifies close codes and caps full jitter', () => {
    expect(reconnectDelay(4009, 4)).toBeNull();
    expect(reconnectDelay(4201, 4)).toBe(0);
    expect(reconnectDelay(4101, 20, () => 0.5)).toBe(15000);
  });
  it('uses fetched sequence, not server high-water mark, to request each page', async () => {
    const cursors: number[] = [],
      delivered: number[] = [];
    await fill(
      8,
      (n) => {
        cursors.push(n);
        return Promise.resolve({ data: [msg(n + 1)], meta: { has_more: n < 10 } });
      },
      (batch) => delivered.push(...batch.map((m) => m.seq)),
    );
    expect(cursors).toEqual([8, 9, 10]);
    expect(delivered).toEqual([9, 10, 11]);
  });
  it('rejects a stalled page', async () => {
    await expect(
      fill(
        1,
        () => Promise.resolve({ data: [], meta: { has_more: true } }),
        () => {},
      ),
    ).rejects.toThrow();
  });
});
