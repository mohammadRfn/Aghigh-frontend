import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { getProduct } from '@/features/catalog';
import {
  cancel,
  cancellable,
  list,
  one,
  type Order,
  poll,
  readSnapshots,
  statuses,
} from '@/features/orders';
import { date, useText } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import { Countdown } from '@/shared/ui/controls';
import { Empty, ErrorBox, Loading, Modal, useLimit } from '@/shared/ui/feedback';
export function Status({ s }: { s: Order['status'] }) {
  const t = useText();
  return (
    <span className={'badge ' + s}>
      {
        {
          pending: t('Pending'),
          reserved: t('Reserved'),
          paid: t('Paid'),
          fulfilled: t('Fulfilled'),
          expired: t('Expired'),
          cancelled: t('Cancelled'),
        }[s]
      }
    </span>
  );
}
function Cancel({ order }: { order: Order }) {
  const [open, set] = useState(false);
  const t = useText(),
    qc = useQueryClient(),
    wait = useLimit();
  const m = useMutation({
    mutationFn: () => cancel(order.id),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['orders'] });
      const old = qc.getQueriesData<InfiniteData<Awaited<ReturnType<typeof list>>>>({
        queryKey: ['orders'],
      });
      qc.setQueriesData<InfiniteData<Awaited<ReturnType<typeof list>>>>(
        { queryKey: ['orders'] },
        (prev) =>
          prev
            ? {
                ...prev,
                pages: prev.pages.map((page) => ({
                  ...page,
                  data: page.data.map((o) =>
                    o.id === order.id ? { ...o, status: 'cancelled' } : o,
                  ),
                })),
              }
            : prev,
      );
      return old;
    },
    onError: (_error, _variables, old) => {
      for (const [key, previous] of old ?? [])
        qc.setQueryData<InfiniteData<Awaited<ReturnType<typeof list>>>>(key, (cur) =>
          cur && previous
            ? {
                ...cur,
                pages: cur.pages.map((page) => ({
                  ...page,
                  data: page.data.map((o) => (o.id === order.id ? order : o)),
                })),
              }
            : cur,
        );
    },
    onSuccess: (r) => {
      qc.setQueryData(['order', order.id], r);
      void qc.invalidateQueries({ queryKey: ['orders'] });
      set(false);
    },
  });
  return cancellable(order.status) || open ? (
    <>
      <button
        className="danger sm"
        onClick={() => {
          set(true);
        }}
      >
        {t('Cancel order')}
      </button>
      <Modal open={open} onOpen={set} title={t('Cancel this order?')}>
        <p>{order.id}</p>
        <button
          className="danger"
          disabled={m.isPending || wait > 0}
          onClick={() => {
            m.mutate();
          }}
        >
          {t('Confirm cancellation')}
        </button>
        <ErrorBox error={m.error} />
      </Modal>
    </>
  ) : null;
}
export function Orders() {
  const t = useText();
  const [status, set] = useState('');
  const q = useInfiniteQuery({
    queryKey: ['orders', status],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => list(status, pageParam, signal),
    getNextPageParam: (p) => p.meta.next_cursor,
  });
  return (
    <section>
      <h1>{t('My orders')}</h1>
      <div className="rail">
        <button
          aria-pressed={!status}
          onClick={() => {
            set('');
          }}
        >
          {t('All')}
        </button>
        {statuses.options.map((s) => (
          <button
            key={s}
            aria-pressed={status === s}
            onClick={() => {
              set(s);
            }}
          >
            <Status s={s} />
          </button>
        ))}
      </div>
      {q.isPending && <Loading />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.data?.pages
        .flatMap((p) => p.data)
        .map((o) => (
          <article className="line order-row" key={o.id}>
            <Link to="/orders/$id" params={{ id: o.id }}>
              <b>{o.id.slice(-8)}</b> · {date(o.created_at)}
            </Link>
            <Status s={o.status} />
            <b>{formatMoney(o.total_minor, o.currency, document.documentElement.lang)}</b>
            <Cancel order={o} />
          </article>
        ))}
      {q.data && !q.data.pages[0]?.data.length && <Empty>{t('No orders here')}</Empty>}
      {q.hasNextPage && (
        <button disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
          {t('Load more')}
        </button>
      )}
    </section>
  );
}
export function OrderDetail({ id }: { id: string }) {
  const [placed] = useState(() => sessionStorage.getItem('aghigh.justPlaced') === id);
  useEffect(() => {
    if (placed) sessionStorage.removeItem('aghigh.justPlaced');
  }, [placed]);

  const t = useText();
  const [start] = useState(Date.now);
  const [now, setNow] = useState(Date.now);
  const q = useQuery({
    queryKey: ['order', id],
    queryFn: ({ signal }) => one(id, signal),
    refetchInterval: (query) =>
      query.state.data ? poll(query.state.data.data.status, Date.now() - start) : false,
    refetchIntervalInBackground: false,
  });
  const o = q.data?.data;
  const products = useQueries({
    queries: (o?.items ?? []).map((l) => ({
      queryKey: ['product', l.product_id],
      queryFn: ({ signal }: { signal: AbortSignal }) => getProduct(l.product_id, signal),
      retry: false,
      staleTime: 30000,
    })),
  });
  useEffect(() => {
    if (o?.status !== 'reserved') return;
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [o?.status]);
  const expiry = o?.expires_at
    ? Math.max(0, Math.ceil((Date.parse(o.expires_at) - now) / 1000))
    : null;
  const { refetch } = q;
  useEffect(() => {
    if (expiry === 0 && o?.status === 'reserved') void refetch();
  }, [expiry, o?.status, refetch]);
  if (!o) return q.isPending ? <Loading /> : <ErrorBox error={q.error} retry={q.refetch} />;
  const saved = readSnapshots();
  return (
    <section>
      <h1>
        {placed && (
          <svg
            className="success-icon"
            viewBox="0 0 32 32"
            aria-label={t('Order placed')}
            role="img"
          >
            <path
              d="m5 16 7 7L27 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              pathLength="1"
            />
          </svg>
        )}
        {t('Order details')}
      </h1>
      <small dir="ltr">{id}</small>
      <div className="detail">
        <div className="panel">
          {o.items.map((l, i) => {
            const p = products[i]?.data?.data,
              im = p?.primary_image?.url ?? saved[l.product_id]?.image;
            return (
              <div className="line" key={l.product_id}>
                {im && (
                  <img
                    width="52"
                    height="52"
                    alt=""
                    src={im}
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                )}
                <span>
                  {l.product_name ??
                    p?.name ??
                    saved[l.product_id]?.name ??
                    t('Unavailable product')}{' '}
                  × {l.quantity}
                </span>
                <b>{formatMoney(l.line_total_minor, l.currency, document.documentElement.lang)}</b>
              </div>
            );
          })}
          <h2>{formatMoney(o.total_minor, o.currency, document.documentElement.lang)}</h2>
        </div>
        <aside className="panel">
          <h2>{t('Order progress')}</h2>
          <ol className="timeline" aria-live="polite">
            {(o.status === 'expired' || o.status === 'cancelled'
              ? [o.status]
              : (['pending', 'reserved', 'paid', 'fulfilled'] as const)
            ).map((s) => (
              <li key={s} aria-current={s === o.status ? 'step' : undefined}>
                <Status s={statuses.parse(s)} />
              </li>
            ))}
          </ol>
          {expiry !== null && o.status === 'reserved' && <Countdown seconds={expiry} />}
          <Cancel order={o} />
        </aside>
      </div>
      <ErrorBox error={q.error} retry={q.refetch} />
    </section>
  );
}
