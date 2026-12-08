import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTable } from '@tanstack/react-table';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';

import { profile, role, useSession } from '@/features/auth';
import { categories, flatten } from '@/features/catalog';
import { env } from '@/shared/config/env';
import { useText } from '@/shared/i18n';
import { fieldText } from '@/shared/lib/form';
import { Empty, ErrorBox, Loading, Modal, useLimit } from '@/shared/ui/feedback';
import { toast } from '@/shared/ui/Toast';

import { admin, type AdminProduct, type imageInput, status } from '../api/admin';
import { CategoryTree } from './CategoryTree';
function useTree() {
  return useQuery({ queryKey: ['categories'], queryFn: categories, staleTime: 30000 });
}
function useDebounce(value: string) {
  const [q, set] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      set(value.trim().length >= 3 ? value.trim() : '');
    }, 350);
    return () => {
      clearTimeout(timer);
    };
  }, [value]);
  return q;
}
export function AdminHome() {
  const t = useText();
  return (
    <section>
      <h1>{t('Administration')}</h1>
      <div className="grid">
        {(
          [
            ['/admin/products', t('Products')],
            ['/admin/categories', t('Categories')],
            ['/admin/inventory', t('Inventory')],
            ['/admin/users', t('Users')],
          ] as const
        ).map(([to, name]) => (
          <Link className="panel tile" key={to} to={to}>
            <h2>{name}</h2>↗
          </Link>
        ))}
      </div>
      {env.VITE_GRAFANA_URL && (
        <a href={env.VITE_GRAFANA_URL} rel="noopener noreferrer">
          Grafana ↗
        </a>
      )}
    </section>
  );
}
export function AdminList({ users = false }: { users?: boolean }) {
  const t = useText(),
    tree = useTree();
  const [text, setText] = useState(''),
    [filter, setFilter] = useState(''),
    [category, setCategory] = useState(''),
    [selected, setSelected] = useState(''),
    [dense, setDense] = useState(false),
    [extra, setExtra] = useState(true);
  const [lookup, setLookup] = useState('');
  const q = useDebounce(text);
  const rows = useInfiniteQuery({
    queryKey: ['admin-list', users, q, filter, category],
    initialPageParam: null as string | null,
    queryFn: async ({
      pageParam,
    }): Promise<{
      data: { id: string; name: string; code: string; status: string }[];
      meta: { next_cursor: string | null; per_page: number };
    }> => {
      if (users) {
        const p = await admin.users(q, filter, pageParam);
        return {
          data: p.data.map((x) => ({
            id: x.id,
            name: x.name,
            code: x.email,
            status: x.role,
          })),
          meta: p.meta,
        };
      }
      const p = await admin.products(q, filter, category, pageParam);
      return {
        data: p.data.map((x) => ({
          id: x.id,
          name: x.name,
          code: x.sku,
          status: x.status,
        })),
        meta: p.meta,
      };
    },
    getNextPageParam: (p) => p.meta.next_cursor,
    gcTime: 0,
  });
  const records = useMemo(() => rows.data?.pages.flatMap((p) => p.data) ?? [], [rows.data]);
  const table = useTable({
    features: {},
    data: records,
    columns: [{ accessorKey: 'name' }, { accessorKey: 'code' }, { accessorKey: 'status' }],
    getRowId: (row) => row.id,
  });
  const labels = users ? role.options : status.options;
  return (
    <section>
      <h1>{users ? t('Users') : t('Products')}</h1>
      <div className="toolbar filters">
        <label>
          {t('Search')}
          <input
            maxLength={100}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
        </label>
        <label>
          {t('Filter')}
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
            }}
          >
            <option value="">{t('All')}</option>
            {labels.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {!users && (
          <>
            <label>
              {t('Category')}
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                }}
              >
                <option value="">{t('All')}</option>
                {flatten(tree.data?.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <Link className="primary" to="/admin/products/new">
              {t('Create product')}
            </Link>
          </>
        )}
        <button
          onClick={() => {
            setDense(!dense);
          }}
        >
          {t('Row density')}
        </button>
        <button
          onClick={() => {
            setExtra(!extra);
          }}
        >
          {users ? 'Email' : 'SKU'}
        </button>
      </div>
      {rows.error && (
        <div className="panel">
          <label>
            {t('Open by UUID')}
            <input
              value={lookup}
              onChange={(e) => {
                setLookup(e.target.value.trim());
              }}
            />
          </label>
          {z.uuid().safeParse(lookup).success &&
            (users ? (
              <button
                onClick={() => {
                  setSelected(lookup);
                }}
              >
                {t('Open profile')}
              </button>
            ) : (
              <Link to="/admin/products/$id" params={{ id: lookup }}>
                {t('Edit product')}
              </Link>
            ))}
        </div>
      )}
      {rows.isPending && <Loading />}
      <ErrorBox error={rows.error} retry={rows.refetch} />
      <div className="table-wrap">
        <table className={dense ? 'dense' : ''}>
          <thead>
            <tr>
              <th>{t('Name')}</th>
              {extra && <th>{users ? 'Email' : 'SKU'}</th>}
              <th>{t('Status')}</th>
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map(({ original: r }) => (
              <tr key={r.id}>
                <td>
                  {users ? (
                    <button
                      onClick={() => {
                        setSelected(r.id);
                      }}
                    >
                      {r.name}
                    </button>
                  ) : (
                    <Link to="/admin/products/$id" params={{ id: r.id }}>
                      {r.name}
                    </Link>
                  )}
                </td>
                {extra && <td>{r.code}</td>}
                <td>
                  <span className={'badge ' + r.status}>{r.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.data && !rows.data.pages[0]?.data.length && <Empty>{t('No matches')}</Empty>}
      {rows.hasNextPage && (
        <button disabled={rows.isFetchingNextPage} onClick={() => void rows.fetchNextPage()}>
          {t('Load more')}
        </button>
      )}
      {selected && (
        <Modal
          open
          onOpen={() => {
            setSelected('');
          }}
          title={t('User role')}
        >
          <UserRole
            id={selected}
            done={() => {
              setSelected('');
              void rows.refetch();
            }}
          />
        </Modal>
      )}
    </section>
  );
}
function UserRole({ id, done }: { id: string; done: () => void }) {
  const t = useText(),
    wait = useLimit(),
    me = useSession((s) => s.user);
  const q = useQuery({ queryKey: ['user', id], queryFn: () => admin.user(id) });
  const [value, set] = useState(''),
    [step, confirm] = useState(0);
  const m = useMutation({
    mutationFn: () => admin.setRole(id, value),
    onSuccess: async () => {
      if (id === me?.id) {
        await profile();
        location.assign('/account');
      }
      done();
    },
  });
  return (
    <>
      {q.isPending && <Loading />}
      <ErrorBox error={q.error || m.error} />
      {q.data && (
        <>
          <p>{q.data.data.email}</p>
          <select
            aria-label={t('Role')}
            value={value || q.data.data.role}
            onChange={(e) => {
              set(e.target.value);
              confirm(0);
            }}
          >
            {role.options.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          {step > 0 && (
            <p role="alert">
              {t('This changes account permissions and is recorded in the audit log.')}
            </p>
          )}
          {step === 2 && <p>{t('You will lose administrator access.')}</p>}
          <button
            disabled={!value || value === q.data.data.role || m.isPending || !!wait}
            onClick={() => {
              if (step < (me?.id === id ? 2 : 1)) confirm(step + 1);
              else m.mutate();
            }}
          >
            {t('Confirm role change')}
          </button>
        </>
      )}
    </>
  );
}
type ImageRow = z.infer<typeof imageInput> & { key: string };
function SortRow({
  row,
  change,
  remove,
}: {
  row: ImageRow;
  change: (row: ImageRow) => void;
  remove: () => void;
}) {
  const t = useText();
  const { setNodeRef, transform, attributes, listeners } = useSortable({ id: row.key });
  return (
    <fieldset ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform) }}>
      <button type="button" {...attributes} {...listeners}>
        {t('Reorder image')}
      </button>
      {(['path', 'alt', 'width', 'height'] as const).map((k) => (
        <label key={k}>
          {k}
          <input
            required
            type={k === 'width' || k === 'height' ? 'number' : 'text'}
            value={row[k]}
            onChange={(e) => {
              change({
                ...row,
                [k]: k === 'width' || k === 'height' ? e.target.valueAsNumber : e.target.value,
              });
            }}
          />
        </label>
      ))}
      <button type="button" onClick={remove}>
        {t('Remove')}
      </button>
    </fieldset>
  );
}
export function Editor({ id }: { id?: string }) {
  const q = useQuery({
    queryKey: ['admin-product', id],
    queryFn: () => admin.product(id ?? ''),
    enabled: !!id,
  });
  if (id && !q.data)
    return q.isPending ? <Loading /> : <ErrorBox error={q.error} retry={q.refetch} />;
  return <ProductForm key={id ?? 'new'} p={q.data?.data} />;
}
function ProductForm({ p }: { p: AdminProduct | undefined }) {
  const tree = useTree(),
    t = useText(),
    nav = useNavigate(),
    wait = useLimit();
  const [images, setImages] = useState<ImageRow[]>(
    () => p?.images.map((i) => ({ ...i, key: i.id })) ?? [],
  );
  const [slug, setSlug] = useState(p?.slug ?? ''),
    [manual, setManual] = useState(!!p),
    [err, setErr] = useState('');
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const m = useMutation({
    mutationFn: (f: FormData) =>
      admin.save(p?.id, {
        category_id: fieldText(f, 'category_id'),
        sku: fieldText(f, 'sku'),
        name: fieldText(f, 'name'),
        slug,
        description: fieldText(f, 'description'),
        status: status.parse(f.get('status')),
        price_minor: Number(f.get('price_minor')),
        currency: fieldText(f, 'currency'),
        ...(p &&
        images.length === p.images.length &&
        images.every((i, n) => {
          const old = p.images[n];
          return (
            old &&
            old.id === i.key &&
            old.alt === i.alt &&
            old.path === i.path &&
            old.width === i.width &&
            old.height === i.height
          );
        })
          ? {}
          : { images: images.map((i, position) => ({ ...i, position })) }),
      }),
    onSuccess: () => {
      toast.success(t('Product saved'));
      void nav({ to: '/admin/products' });
    },
    onError: (e) => {
      if (e instanceof z.ZodError)
        setErr(e.issues.map((i) => i.path.join('.') + ' · ' + i.message).join('\n'));
    },
  });
  function reorder(e: DragEndEvent) {
    if (e.over)
      setImages(
        arrayMove(
          images,
          images.findIndex((i) => i.key === e.active.id),
          images.findIndex((i) => i.key === e.over?.id),
        ),
      );
  }
  return (
    <section className="panel">
      <h1>{p ? t('Edit product') : t('Create product')}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setErr('');
          m.mutate(new FormData(e.currentTarget));
        }}
      >
        <label>
          {t('Name')}
          <input
            required
            maxLength={200}
            name="name"
            defaultValue={p?.name}
            onChange={(e) => {
              if (!manual)
                setSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, ''),
                );
            }}
          />
        </label>
        <label>
          Slug
          <input
            required
            value={slug}
            onChange={(e) => {
              setManual(true);
              setSlug(e.target.value);
            }}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
        </label>
        <label>
          SKU
          <input name="sku" defaultValue={p?.sku} required maxLength={80} />
        </label>
        <label>
          {t('Category')}
          <select required name="category_id" defaultValue={p?.category_id}>
            {flatten(tree.data?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Price in minor units')}
          <input name="price_minor" type="number" min={1} required defaultValue={p?.price_minor} />
        </label>
        <label>
          {t('Currency')}
          <input name="currency" required defaultValue={p?.currency ?? 'IRR'} maxLength={3} />
        </label>
        <label>
          {t('Description')}
          <textarea name="description" maxLength={20000} defaultValue={p?.description ?? ''} />
        </label>
        <label>
          {t('Status')}
          <select name="status" defaultValue={p?.status ?? 'draft'}>
            {status.options
              .filter((s) => !(p?.status === 'archived' && s === 'active'))
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
        </label>
        <DndContext sensors={sensors} onDragEnd={reorder}>
          <SortableContext items={images.map((i) => i.key)}>
            {images.map((i, n) => (
              <SortRow
                key={i.key}
                row={i}
                change={(r) => {
                  setImages(images.map((v, j) => (j === n ? r : v)));
                }}
                remove={() => {
                  setImages(images.filter((v) => v.key !== i.key));
                }}
              />
            ))}
          </SortableContext>
        </DndContext>
        <button
          type="button"
          disabled={images.length >= 10}
          onClick={() => {
            setImages([
              ...images,
              {
                key: crypto.randomUUID(),
                path: '',
                alt: '',
                width: 1,
                height: 1,
                position: images.length,
              },
            ]);
          }}
        >
          {t('Add image')}
        </button>
        {err && <p role="alert">{err}</p>}
        <ErrorBox error={m.error || tree.error} />
        <button className="primary" disabled={m.isPending || !!wait}>
          {t('Save product')}
        </button>
      </form>
    </section>
  );
}
function categorySlug(name: string, typed: string) {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  return clean(typed) || clean(name) || 'cat-' + Math.random().toString(36).slice(2, 8);
}
export function Categories() {
  const t = useText(),
    tree = useTree(),
    wait = useLimit();
  const all = flatten(tree.data?.data ?? []);
  const [id, set] = useState('');
  const c = all.find((c) => c.id === id);
  const parent = all.find((n) => n.children.some((x) => x.id === id));
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (f: FormData) =>
      admin.category(id, {
        name: fieldText(f, 'name'),
        slug: categorySlug(fieldText(f, 'name'), fieldText(f, 'slug')),
        position: Number(f.get('position')),
        parent_id: fieldText(f, 'parent') || null,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['categories'] });
      set('');
      toast.success(t('Category saved'));
    },
  });
  return (
    <section>
      <h1>{t('Category tree')}</h1>
      <ErrorBox error={tree.error || m.error} />
      <div className="detail">
        <div className="panel">
          <button
            onClick={() => {
              set('');
            }}
          >
            {t('New category')}
          </button>
          <CategoryTree nodes={tree.data?.data ?? []} select={set} />
        </div>
        <form
          className="panel"
          key={id}
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(new FormData(e.currentTarget));
          }}
        >
          <label>
            {t('Name')}
            <input required name="name" maxLength={160} defaultValue={c?.name} />
          </label>
          <label>
            Slug
            <input name="slug" defaultValue={c?.slug} placeholder="accessories" />
            <small>{t('Slug hint')}</small>
          </label>
          <label>
            {t('Position')}
            <input type="number" name="position" min={0} defaultValue={c?.position ?? 0} />
          </label>
          <label>
            {t('Parent')}
            <select name="parent" defaultValue={parent?.id ?? ''}>
              <option value="">{t('Top level')}</option>
              {all
                .filter((n) => n.id !== id)
                .map((n) => (
                  <option value={n.id} key={n.id}>
                    {n.name}
                  </option>
                ))}
            </select>
          </label>
          <button disabled={m.isPending || !!wait}>{t('Save')}</button>
        </form>
      </div>
    </section>
  );
}
export function Inventory() {
  const t = useText(),
    wait = useLimit();
  const [id, setId] = useState(''),
    [text, setText] = useState(''),
    [quantity, setQuantity] = useState(0),
    [open, setOpen] = useState(false);
  const q = useDebounce(text);
  const term = q.length >= 3 && q.length <= 100 && !z.uuid().safeParse(q).success ? q : '';
  const list = useInfiniteQuery({
    queryKey: ['inventory-products', term],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => admin.products(term, '', '', pageParam),
    getNextPageParam: (p) => p.meta.next_cursor,
    gcTime: 0,
  });
  const rows = list.data?.pages.flatMap((p) => p.data) ?? [];
  const stock = useQuery({
    queryKey: ['stock', id],
    queryFn: () => admin.stock(id),
    enabled: !!id,
  });
  const m = useMutation({
    mutationFn: () => admin.setStock(id, quantity),
    onSuccess: async () => {
      await stock.refetch();
      setOpen(false);
      toast.success(t('Inventory updated'));
    },
  });
  return (
    <section>
      <h1>{t('Inventory')}</h1>
      <label>
        {t('Product name or UUID')}
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (z.uuid().safeParse(e.target.value).success) setId(e.target.value);
          }}
        />
      </label>
      {stock.isFetching && <Loading />}
      <ErrorBox error={stock.error || list.error} retry={stock.refetch} />
      {stock.data && (
        <div className="panel">
          <small>{id}</small>
          <div className="stock-breakdown" aria-hidden="true">
            {(['available', 'reserved', 'sold'] as const).map((kind) => (
              <span key={kind} data-kind={kind} style={{ flexGrow: stock.data.data[kind] }} />
            ))}
          </div>
          <dl className="rail">
            {(
              [
                ['initial', 'Initial stock'],
                ['available', 'Available'],
                ['reserved', 'Reserved'],
                ['sold', 'Sold'],
              ] as const
            ).map(([kind, label]) => (
              <div key={kind}>
                <dt>{t(label)}</dt>
                <dd>{stock.data.data[kind].toLocaleString(document.documentElement.lang)}</dd>
              </div>
            ))}
          </dl>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setOpen(true);
            }}
          >
            <label>
              {t('Set total quantity')}
              <input
                type="number"
                min={0}
                required
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.valueAsNumber);
                }}
              />
            </label>
            <button>{t('Update stock')}</button>
          </form>
        </div>
      )}
      {list.isPending && <Loading />}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t('Name')}</th>
              <th>SKU</th>
              <th>{t('Status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} data-on={p.id === id || undefined}>
                <td>
                  <button
                    onClick={() => {
                      setId(p.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    {p.name}
                  </button>
                </td>
                <td>{p.sku}</td>
                <td>
                  <span className={'badge ' + p.status}>{p.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.data && !rows.length && <Empty>{t('No matches')}</Empty>}
      {list.hasNextPage && (
        <button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          {t('Load more')}
        </button>
      )}
      <Modal open={open} onOpen={setOpen} title={t('Confirm stock adjustment')}>
        <p>
          {stock.data?.data.initial} → {quantity}
        </p>
        <ErrorBox error={m.error} />
        <button
          disabled={m.isPending || !!wait}
          onClick={() => {
            m.mutate();
          }}
        >
          {t('Confirm')}
        </button>
      </Modal>
    </section>
  );
}
