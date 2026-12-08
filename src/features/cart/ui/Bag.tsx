import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import { add, saveCart, useCart } from '@/features/cart';
import { getProduct } from '@/features/catalog';
import { checkoutKey, forgetKey, payload, place, remember } from '@/features/orders';
import { ApiError } from '@/shared/api/http';
import { env } from '@/shared/config/env';
import { useText } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import { NumberTicker, Stepper } from '@/shared/ui/controls';
import { Empty, ErrorBox, Loading, useLimit } from '@/shared/ui/feedback';
import { toast } from '@/shared/ui/Toast';
export function Bag({ checkout = false }: { checkout?: boolean }) {
  const t = useText();
  const { lines, owner } = useCart();
  const nav = useNavigate();
  const qc = useQueryClient();
  const wait = useLimit();
  const lock = useRef(false);
  const [blocked, setBlocked] = useState<string[]>([]);
  const diffKey = 'aghigh.priceChanges.' + owner;
  const [diff, setDiff] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(diffKey) ?? '[]');
      return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const queries = useQueries({
    queries: lines.map((l) => ({
      queryKey: ['cart-check', owner, l.product.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => getProduct(l.product.id, signal),
      staleTime: 30000,
      refetchOnMount: 'always' as const,
      retry: false,
    })),
  });
  const fetching = queries.some((q) => q.isFetching);
  const failure = queries.find(
    (q) => q.error && !(q.error instanceof ApiError && q.error.status === 404),
  );
  useEffect(() => {
    if (fetching) return;
    const notes: string[] = [];
    const updated = lines.flatMap((l, i) => {
      const q = queries[i];
      if (q?.error instanceof ApiError && q.error.status === 404) {
        notes.push(l.product.name + ' · ' + t('Removed'));
        return [];
      }
      const p = q?.data?.data;
      if (p && (p.price_minor !== l.product.price_minor || p.currency !== l.product.currency)) {
        notes.push(
          l.product.name +
            ' · ' +
            formatMoney(l.product.price_minor, l.product.currency, document.documentElement.lang) +
            ' → ' +
            formatMoney(p.price_minor, p.currency, document.documentElement.lang),
        );
        return [{ ...l, product: p }];
      }
      return [l];
    });
    if (notes.length) {
      sessionStorage.setItem(diffKey, JSON.stringify([...diff, ...notes]));
      saveCart(updated);
      // Price changes are external server events that require an explicit acknowledgement.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDiff((prev) => [...prev, ...notes]);
    }
  }, [fetching, queries, lines, t, diff, diffKey]);
  useEffect(() => {
    if (checkout && lines.length) void checkoutKey(owner, payload(lines));
  }, [checkout, lines, owner]);
  const submit = useMutation({
    mutationFn: async () => {
      const items = payload(lines);
      return place(items, await checkoutKey(owner, items));
    },
    onSuccess: async (r) => {
      sessionStorage.setItem('aghigh.justPlaced', r.data.id);
      remember(lines);
      forgetKey(owner);
      saveCart([]);
      qc.setQueryData(['order', r.data.id], r);
      await nav({ to: '/orders/$id', params: { id: r.data.id } });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.slug === 'out-of-stock') {
        forgetKey(owner);
        const ids = e.extensions.product_ids;
        setBlocked(Array.isArray(ids) ? ids.filter((v): v is string => typeof v === 'string') : []);
      }
    },
    onSettled: () => {
      lock.current = false;
    },
  });
  const totals = new Map<string, bigint>();
  for (const { product: p, quantity } of lines)
    totals.set(
      p.currency,
      (totals.get(p.currency) ?? 0n) + BigInt(p.price_minor) * BigInt(quantity),
    );
  return (
    <section>
      <h1>{checkout ? t('Review your order') : t('Shopping bag')}</h1>
      {diff.length > 0 && (
        <div className="panel" role="status">
          {diff.map((s) => (
            <p key={s}>{s}</p>
          ))}
          <button
            onClick={() => {
              sessionStorage.removeItem(diffKey);
              setDiff([]);
            }}
          >
            {t('Accept changes')}
          </button>
        </div>
      )}
      <ErrorBox error={failure?.error} retry={failure?.refetch} />
      <ErrorBox error={submit.error} />
      {fetching && <Loading />}
      {!lines.length ? (
        <Empty>
          <p>{t('Your bag is empty')}</p>
          <Link className="primary" to="/products" search={{ sort: 'newest' }}>
            {t('Explore products')}
          </Link>
        </Empty>
      ) : (
        <div className="detail">
          <div>
            {lines.map((l) => (
              <motion.article layout className="line cart-line" key={l.product.id}>
                {l.product.primary_image ? (
                  <img
                    src={l.product.primary_image.url}
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.visibility = 'hidden';
                    }}
                  />
                ) : (
                  <span className="thumb" aria-hidden="true" />
                )}
                <div>
                  <h3>{l.product.name}</h3>
                  <small>
                    {formatMoney(
                      l.product.price_minor,
                      l.product.currency,
                      document.documentElement.lang,
                    )}
                  </small>
                  {blocked.includes(l.product.id) && <p role="alert">{t('Insufficient stock')}</p>}
                </div>
                <Stepper
                  label={t('Quantity') + ' ' + l.product.name}
                  value={l.quantity}
                  max={env.VITE_ORDER_MAX_QUANTITY}
                  disabled={submit.isPending}
                  onChange={(n) => {
                    saveCart(lines.map((x) => (x === l ? { ...l, quantity: n } : x)));
                    setBlocked((b) => b.filter((id) => id !== l.product.id));
                  }}
                />
                <button
                  className="danger sm"
                  disabled={submit.isPending}
                  onClick={() => {
                    saveCart(lines.filter((x) => x !== l));
                    setBlocked((b) => b.filter((id) => id !== l.product.id));
                    toast(t('Item removed'), {
                      action: {
                        label: t('Undo'),
                        onClick: () => {
                          if (useCart.getState().owner === owner) add(l.product, l.quantity);
                        },
                      },
                    });
                  }}
                >
                  {t('Remove')}
                </button>
              </motion.article>
            ))}
          </div>
          <aside className="panel sticky">
            <h2>{t('Order total')}</h2>
            {[...totals].map(([cur, n]) => (
              <h3 key={cur}>
                <NumberTicker
                  value={n}
                  format={(v) => formatMoney(v, cur, document.documentElement.lang)}
                />
              </h3>
            ))}
            <button
              className="primary"
              disabled={
                !!failure ||
                fetching ||
                !!diff.length ||
                !!blocked.length ||
                submit.isPending ||
                wait > 0
              }
              onClick={() => {
                if (checkout) {
                  if (lock.current) return;
                  lock.current = true;
                  submit.mutate();
                } else void nav({ to: '/checkout' });
              }}
            >
              {checkout ? t('Place order') : t('Continue to checkout')}
            </button>
          </aside>
        </div>
      )}
    </section>
  );
}
