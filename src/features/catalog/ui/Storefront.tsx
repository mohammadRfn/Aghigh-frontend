import { lazy, Suspense } from 'react';

import { fieldText } from '@/shared/lib/form';

import { PriceRange } from './PriceRange';
const Lightbox = lazy(() => import('./Lightbox').then((m) => ({ default: m.Lightbox })));
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowUpRight, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';

import { add } from '@/features/cart';
import {
  categories,
  filters,
  flatten,
  getProduct,
  type Product,
  products,
} from '@/features/catalog';
import { ApiError } from '@/shared/api/http';
import { env } from '@/shared/config/env';
import { useText } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/money';
import { Stepper } from '@/shared/ui/controls';
import { Empty, ErrorBox, Loading, Modal } from '@/shared/ui/feedback';
import { toast } from '@/shared/ui/Toast';
export function Photo({
  p,
  src,
  alt,
  priority = false,
}: {
  p: Product;
  src?: string | undefined;
  alt?: string | undefined;
  priority?: boolean;
}) {
  const url = src ?? p.primary_image?.url;
  const [failed, set] = useState('');
  return (
    <div
      className="photo"
      style={{ '--hue': String(12 + (p.id.charCodeAt(0) % 30)) } as React.CSSProperties}
    >
      {url && failed !== url ? (
        <img
          src={url}
          alt={alt ?? p.primary_image?.alt ?? p.name}
          width={600}
          height={480}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          onError={() => {
            set(url);
          }}
        />
      ) : (
        <span aria-label={p.name}>{p.name.slice(0, 1)}</span>
      )}
    </div>
  );
}
function Add({ p, n = 1 }: { p: Product; n?: number }) {
  const t = useText();
  return (
    <button
      className="buy"
      onClick={(e) => {
        if (add(p, n)) {
          toast.success(t('Added to your bag'));
          if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const target = document.querySelector('.actions .bag')?.getBoundingClientRect(),
              source = e.currentTarget.getBoundingClientRect();
            if (target) {
              const dot = document.createElement('span');
              dot.className = 'fly-dot';
              dot.dir = 'ltr';
              dot.style.transform =
                'translate(' + String(source.x) + 'px,' + String(source.y) + 'px)';
              document.body.append(dot);
              const animation = dot.animate(
                [
                  { transform: dot.style.transform },
                  {
                    transform:
                      'translate(' + String(target.x) + 'px,' + String(target.y) + 'px) scale(.4)',
                    opacity: 0,
                  },
                ],
                { duration: 340, easing: 'ease-out' },
              );
              animation.onfinish = () => {
                dot.remove();
              };
            }
          }
        } else toast.error(t('Cart limit reached'));
      }}
    >
      <Plus size={16} />
      {t('Add to bag')}
    </button>
  );
}
function Card({ p, priority }: { p: Product; priority: boolean }) {
  'use memo';
  const qc = useQueryClient();
  const pre = () =>
    void qc
      .query({
        queryKey: ['product', p.slug],
        queryFn: ({ signal }) => getProduct(p.slug, signal),
        staleTime: 30000,
      })
      .catch(() => {});
  return (
    <article className="card" style={{ viewTransitionName: 'product-' + p.id }}>
      <Link to="/products/$slug" params={{ slug: p.slug }} onFocus={pre} onMouseEnter={pre}>
        <Photo p={p} priority={priority} />
        <small>{p.category.name}</small>
        <h2>{p.name}</h2>
      </Link>
      <footer>
        <b>{formatMoney(p.price_minor, p.currency, document.documentElement.lang)}</b>
        <Add p={p} />
      </footer>
    </article>
  );
}
type Filters = z.output<typeof filters>;
export function Catalog({
  home = false,
  params = { sort: 'newest' },
}: {
  home?: boolean;
  params?: Filters;
}) {
  const t = useText();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [draft, setDraft] = useState(params.q ?? '');
  const [filterOpen, setFilterOpen] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const update = (next: Partial<Filters>) =>
    void navigate({ to: '/products', search: { ...params, ...next }, replace: true });
  const [previousQuery, setPreviousQuery] = useState(params.q);
  if (previousQuery !== params.q) {
    setPreviousQuery(params.q);
    setDraft(params.q ?? '');
  }
  useEffect(() => {
    const text = draft.trim();
    if (home || text === (params.q ?? '') || (text && text.length < 3)) return;
    const id = setTimeout(
      () =>
        void navigate({
          to: '/products',
          search: { ...params, q: text || undefined },
          replace: true,
        }),
      350,
    );
    return () => {
      clearTimeout(id);
    };
  }, [draft, params, home, navigate]);
  const tree = useQuery({ queryKey: ['categories'], queryFn: categories, staleTime: 30000 });
  const feed = useInfiniteQuery({
    queryKey: ['products', params],
    queryFn: ({ pageParam, signal }) => products(params, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
    staleTime: 30000,
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (feed.error instanceof ApiError && feed.error.status === 400 && feed.data?.pages.length)
      void qc.resetQueries({ queryKey: ['products', params], exact: true });
  }, [feed.error, feed.data, params, qc]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    const node = sentinel.current;
    if (
      home ||
      !node ||
      !hasNextPage ||
      isFetchingNextPage ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void fetchNextPage();
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [home, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const items = feed.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <>
      {home && (
        <section className="hero">
          <div className="stone-art" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="hero-copy">
            <span className="brandline">AGHIGH COLLECTION</span>
            <h1>{t('The Aghigh collection')}</h1>
            <Link className="primary" to="/products" search={{ sort: 'newest' }}>
              {t('Explore products')}
              <ArrowUpRight size={18} />
            </Link>
          </div>
        </section>
      )}
      <section className="section">
        <header className="section-head">
          <div>
            <small>AGHIGH / {home ? 'COLLECTION' : 'CATALOG'}</small>
            <h1>{home ? t('New arrivals') : t('Product catalog')}</h1>
          </div>
          {home ? (
            <Link to="/products" search={{ sort: 'newest' }}>
              {t('View all')} ↗
            </Link>
          ) : (
            <button
              onClick={() => {
                setFilterOpen(true);
              }}
            >
              <SlidersHorizontal size={17} />
              {t('Filters')}
            </button>
          )}
        </header>
        <div className="rail">
          <Link to="/products" search={{ sort: 'newest' }} data-on={!params.category || undefined}>
            {t('All products')}
          </Link>
          {tree.data?.data.map((c) => (
            <Link
              key={c.id}
              to="/products"
              search={{ category: c.id, sort: 'newest' }}
              data-on={params.category === c.id || undefined}
            >
              {c.name}
            </Link>
          ))}
        </div>
        <ErrorBox error={tree.error} retry={tree.refetch} />
        {!home && (
          <div className="toolbar">
            <label>
              <Search size={16} />
              <input
                aria-label={t('Search products')}
                placeholder={t('Search products')}
                value={draft}
                maxLength={100}
                onChange={(e) => {
                  setDraft(e.target.value);
                }}
              />
            </label>
            <select
              aria-label={t('Sort')}
              value={params.sort}
              onChange={(e) => {
                update({ sort: filters.parse({ sort: e.target.value }).sort });
              }}
            >
              <option value="newest">{t('Newest')}</option>
              <option value="price_asc">{t('Lowest price')}</option>
              <option value="price_desc">{t('Highest price')}</option>
            </select>
          </div>
        )}
        <Modal title={t('Filters')} open={filterOpen} onOpen={setFilterOpen}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const min = fieldText(f, 'min'),
                max = fieldText(f, 'max');
              if (min && max && Number(min) > Number(max)) {
                toast.error(t('Check the price range'));
                return;
              }
              update({
                category: fieldText(f, 'cat') || undefined,
                min_price: min ? Number(min) : undefined,
                max_price: max ? Number(max) : undefined,
              });
              setFilterOpen(false);
            }}
          >
            <label>
              {t('Category')}
              <select name="cat" defaultValue={params.category}>
                <option value="">{t('All')}</option>
                {flatten(tree.data?.data ?? []).map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <PriceRange
              min={params.min_price}
              max={params.max_price}
              observed={Math.max(0, ...items.map((i) => i.price_minor))}
              currency={items[0]?.currency ?? 'IRR'}
            />
            <button className="primary">{t('Apply')}</button>
          </form>
        </Modal>
        {feed.isPending ? <Loading /> : null}
        <ErrorBox error={feed.error} retry={feed.refetch} />
        {!feed.isPending && !feed.error && !items.length && (
          <Empty>{t('No products match these filters.')}</Empty>
        )}
        <div className="grid">
          {(home ? items.slice(0, 8) : items).map((p, i) => (
            <Card key={p.id} p={p} priority={i === 0} />
          ))}
        </div>
        {!home && hasNextPage && (
          <div ref={sentinel}>
            <button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
              {t('Load more')}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
export function ProductDetail({ slug }: { slug: string }) {
  const t = useText();
  const q = useQuery({
    queryKey: ['product', slug],
    queryFn: ({ signal }) => getProduct(slug, signal),
    staleTime: 30000,
  });
  const [index, select] = useState(0),
    [zoom, setZoom] = useState(false),
    [n, setN] = useState(1);
  if (q.isPending) return <Loading />;
  if (!q.data) return <ErrorBox error={q.error} retry={q.refetch} />;
  const p = q.data.data;
  const current = p.images[index];
  return (
    <section className="detail">
      <div>
        <button
          className="gallery"
          onClick={() => {
            setZoom(true);
          }}
          aria-label={t('Enlarge image')}
        >
          <Photo p={p} src={current?.url} alt={current?.alt} priority />
        </button>
        <div className="rail">
          {p.images.map((img, i) => (
            <button
              key={img.id}
              aria-pressed={i === index}
              onClick={() => {
                select(i);
              }}
            >
              <img
                loading="lazy"
                width="54"
                height="44"
                src={img.url}
                alt={img.alt}
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
              />
              <span>{img.alt}</span>
            </button>
          ))}
        </div>
      </div>
      <div style={{ viewTransitionName: 'product-' + p.id }} className="panel sticky">
        <small>
          {p.category.name} / {p.sku}
        </small>
        <h1>{p.name}</h1>
        <p>{p.description}</p>
        <h2>{formatMoney(p.price_minor, p.currency, document.documentElement.lang)}</h2>
        <Stepper
          label={t('Quantity')}
          value={n}
          max={env.VITE_ORDER_MAX_QUANTITY}
          onChange={setN}
        />
        <Add p={p} n={n} />
      </div>
      {zoom && (
        <Suspense>
          <Lightbox
            p={p}
            images={p.images}
            open={zoom}
            onOpen={setZoom}
            index={index}
            select={select}
          />
        </Suspense>
      )}
    </section>
  );
}
