# PROMPT: Build "Aghigh Web", the complete enterprise frontend for the Aghigh e-commerce API

You are a principal frontend engineer. Build a complete, production-grade, TypeScript-only single-page application that is the web client of an existing Laravel 13 JSON API called **Aghigh** (modular e-commerce: Identity, Catalog, Inventory, Ordering, Payment, Chat). The backend already exists and runs separately; you build ONLY the new frontend app in its own repository (`aghigh-web`). Do not modify or reimplement the backend.

Quality bar: this is a portfolio/enterprise showcase. It must feel like a funded product: fast, accessible, polished, animated, resilient to every failure mode the API can produce. "Works on the happy path" is not acceptable.

---

## 0. Delivery protocol (follow exactly)

**Mode A: you can create files and run commands (Claude Code, Cursor agent, etc.).** Do the entire build in one run: scaffold, implement every feature below, then run `pnpm typecheck && pnpm lint && pnpm test && pnpm build` and fix until all four pass. Finish with a short summary: file tree, commands, env vars, assumptions, backend gaps hit.

**Mode B: chat only.** Deliver in 8 batches. Each batch contains COMPLETE files (never "rest is similar", never `// ...`, never TODO), each preceded by its exact repo-relative path. End each batch with `BATCH n/8 DONE. Reply "continue".` Batches:
B0 check the existing skeleton (section 0.1) and add only the missing tooling; B1 shared layer (api client, auth core, errors, i18n, ui primitives, theme); B2 auth feature + account; B3 catalog + cart; B4 checkout + orders; B5 chat (customer widget + agent console); B6 admin panel; B7 tests, Dockerfile/nginx, CI, README.

**Output rules:** send only new or modified files with their exact path; never re-send unchanged files. When a later step must change an already delivered file, give a WSL bash command (heredoc / small python or sed patch) that applies the change directly, not manual find-and-replace instructions. New files may be given as `cat > path <<'EOF'` heredocs.

**Hard rules:** no `any`, no `@ts-ignore`, no `// TODO`, no placeholder text, no fake data in production code paths, no invented endpoints. Anything the backend does not provide is handled as described in section 9.

---

## 0.1 The repository already contains a skeleton (the user pastes `STRUCTURE.md` next to this brief)

- **Tooling is done and green** (`pnpm typecheck`, `lint`, `test`, `build` all pass): `package.json`, `tsconfig.json` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), `vite.config.ts` (TanStack Router plugin, Tailwind v4, Vitest, port 5173), ESLint flat config, Prettier, `.env.example`, `src/shared/config/env.ts` (zod). Do **not** re-create them. Change one only to add what this brief needs (shadcn/ui init, Playwright config, Husky/lint-staged, Sentry init, Dockerfile/nginx) and say which file you changed and why.
- **Installed dependencies** (do not re-add): react, react-dom, TanStack Router/Query/Table/Virtual (+ router plugin/cli and devtools), zustand, react-hook-form, @hookform/resolvers, zod, motion, laravel-echo, pusher-js, i18next, react-i18next, @fontsource-variable/vazirmatn and inter, lucide-react, sonner, cmdk, class-variance-authority, clsx, tailwind-merge, dnd-kit, @sentry/react; dev: typescript **6** (typescript-eslint does not support TypeScript 7 yet; do not upgrade), vite, vitest, jsdom, Testing Library, msw, fast-check, @playwright/test, eslint stack, prettier. Install anything else (for example the Radix packages that shadcn needs) only when a component requires it.
- **Folder structure is fixed.** `src/features/{auth,catalog,cart,orders,chat,support,admin,account}/{api,model,ui,lib}`, `src/shared/{api,config,i18n,ui,lib}`, `src/app`, `src/routes`. Each module folder has a `README.md` stating what it owns and which endpoints it uses: follow it, and keep those READMEs accurate if you change a module's responsibility.
- **Routes:** every file under `src/routes` marked `// SKELETON STUB` is a placeholder for one screen of section 4. Replace the component, keep the route path. Run `pnpm routes` after adding or renaming a route file; `src/routeTree.gen.ts` is generated and committed.
- Never leave a `SKELETON STUB` marker, an empty `.gitkeep` folder that should hold code, or an empty `fa.json`/`en.json` in the final result.

---

## 1. Stack (all TypeScript, `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`)

Use the latest stable majors at build time (verify with `pnpm view <pkg> version`; pin exact versions after install; Node 22+ LTS; pnpm via corepack).

- React 19 + Vite + `@vitejs/plugin-react`; React Compiler if stable.
- Routing: **TanStack Router** (file-based, type-safe search params validated with zod).
- Server state: **TanStack Query v5** (infinite queries for keyset cursors, optimistic updates, devtools in dev only).
- Client state: **zustand** (auth session, cart, UI prefs, chat connection state).
- Forms: react-hook-form + zod resolvers. zod schemas are the single source of truth: every API response is parsed with zod at the boundary (a schema mismatch is reported as an error with the request id, never silently accepted).
- Styling: **Tailwind CSS v4** + shadcn/ui (Radix primitives) + `class-variance-authority`. Design tokens as CSS variables (OKLCH). **Logical properties only** (`ms-`, `pe-`, `start-`, `inset-inline-*`) so RTL and LTR both work.
- Motion: **`motion`** (`motion/react`) for component and layout animation; View Transitions API for route changes where supported (graceful fallback); `prefers-reduced-motion` must disable all non-essential motion (global `MotionConfig reducedMotion="user"`).
- Realtime: `laravel-echo` + `pusher-js` (Reverb, Pusher protocol 7).
- Tables/virtualization/dnd: TanStack Table, TanStack Virtual, dnd-kit. Command palette: cmdk. Toasts: sonner. Icons: lucide-react. Charts only if backed by real data (see admin).
- i18n: i18next + react-i18next. Languages: **Persian (fa, RTL, default)** and **English (en, LTR)**, switchable at runtime, persisted. Persian digits and Jalali dates via `Intl` (`fa-IR`, `fa-IR-u-ca-persian`). Font: `@fontsource-variable/vazirmatn` (self-hosted) + a Latin variable font; no third-party font CDNs.
- Quality: ESLint flat config (typescript-eslint strict-type-checked, react-hooks, jsx-a11y, import sorting), Prettier, Vitest + Testing Library + MSW, Playwright (e2e), Husky + lint-staged, Commitlint optional.
- Observability: `@sentry/react` enabled only when `VITE_SENTRY_DSN` is set (the backend reports to a Sentry-compatible GlitchTip). Attach `request_id` of failed API calls as a tag.

---

## 2. Environment and runtime topology

`.env.example` (and typed, zod-validated `src/shared/config/env.ts` that fails fast at boot with a readable error screen):

```
VITE_API_URL=http://localhost:8000/api/v1
VITE_API_ORIGIN=http://localhost:8000
VITE_REVERB_APP_KEY=
VITE_REVERB_HOST=localhost
VITE_REVERB_PORT=8000
VITE_REVERB_SCHEME=http
VITE_SENTRY_DSN=
VITE_GRAFANA_URL=
VITE_ORDER_MAX_ITEMS=20
VITE_ORDER_MAX_QUANTITY=10
VITE_CURRENCY_DISPLAY=minor        # minor | toman (toman = minor/10, display only)
```

Backend env for local development: `AUTH_VERIFY_REDIRECT=true` (verify link lands on the SPA), `CORS_ALLOWED_ORIGINS` and `AUTH_FRONTEND_URL` = `http://localhost:5173`.

Dev server: `http://localhost:5173` (this exact origin is the backend's default `CORS_ALLOWED_ORIGINS`, `AUTH_FRONTEND_URL` and Reverb allowed origin). The browser calls the API **directly** at `http://localhost:8000` (no Vite proxy): `localhost:5173` and `localhost:8000` are same-site, so the `SameSite=Strict` refresh cookie works. Every API `fetch` uses `credentials: 'include'`.

Production assumption: SPA and API live on the same registrable domain (e.g. `app.example.com` and `api.example.com`) so the strict cookie still works; WebSocket is `wss` on 443 via the same host as the API. Document this in the README.

---

## 3. Backend contract (authoritative; implement exactly)

Base path `/api/v1`. Always send `Accept: application/json`. Send a fresh `X-Request-Id` (UUID) on every request and surface the response `X-Request-Id` in error UIs ("Copy support code"). IDs are UUIDv7 strings. **Money is integer minor units + ISO currency code (default `IRR`), never floats.** Timestamps are ISO-8601 Zulu strings.

### 3.1 Error format (RFC 9457 `application/problem+json`)
Fields: `type`, `title`, `status`, `detail`, `instance`, `request_id`, plus extensions: `errors` (422: `{field: string[]}`), `product_ids` (409 `out-of-stock`: `string[]`). Do not rely on `type` being a bare slug: take its last path segment (`out-of-stock`, `invalid-credentials`, ...). 5xx never leak details. 429 carries `Retry-After` and `RateLimit-Limit/Remaining/Reset` headers (exposed via CORS): show a live countdown and disable the triggering action until it elapses. 503 means a fail-closed dependency (Redis) is down: show a calm "temporarily unavailable, retry" state with backoff.
Build one `ApiError` class (status, slug, detail, requestId, errors, extensions, retryAfter) and one exhaustive mapping from slug to localized message. Unknown slugs fall back to `detail`.

### 3.2 Auth (Identity)
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | `{name(≤100), email, password, password_confirmation}` → **202** with a generic message (identical whether or not the account exists). Password policy: min 12 chars, not in a common-password list, must not contain the email. Show a strength meter + server `errors`. |
| POST | `/auth/email/resend` | `{email}` → 202 generic. |
| GET | `/auth/email/verify/{id}/{hash}?expires&signature` | Signed URL built by the backend and emailed; returns JSON `{message}`. |
| POST | `/auth/login` | `{email,password}` → 200 `{access_token, token_type:"Bearer", expires_in:<seconds>}` and sets HttpOnly cookie `aghigh_refresh` (path `/api/v1/auth`, SameSite=Strict). 401 `invalid-credentials` (same for unknown email, wrong password, locked account: never reveal which). 403 `email-not-verified` (only after a correct password) → offer resend. 429 per-IP+email limiter; there is also a separate per-account lockout (5 failures, exponential 30 s up to 15 min) which surfaces as 401/429. |
| POST | `/auth/refresh` | No body; needs the cookie and an allowed `Origin` header (the browser adds it). 200 same shape as login (cookie rotated). Errors: 401 `refresh-token-conflict` (another tab just rotated within a 5 s grace; **no Set-Cookie, do not log out**), 401 `refresh-token-reused` (family revoked → hard logout), 401 missing/expired, 403 `origin-not-allowed` (config error screen), 503 state down (never treat as logged out). |
| POST | `/auth/logout` | Bearer + Origin → 200; cookie cleared. |
| POST | `/auth/forgot-password` | `{email}` → 202 generic. |
| POST | `/auth/reset-password` | `{id(uuid), token(64 hex), password(min 12), password_confirmation}` → 200, all sessions revoked. The emailed link opens **the frontend**: `/reset-password?id=<uuid>&token=<hex>`. |
| GET | `/me` | `{data:{id,name,email,role,email_verified}}`; `role ∈ customer | support_agent | admin`. |
| GET | `/users/{id}` | self or admin. 403 for others (authorization is checked before lookup). |
| PATCH | `/users/{id}/role` | admin only, `{role}`. |
| GET | `/admin/users` | **admin only** (403 for everyone else, before validation). Query: `q` (3–100 chars, literal case-insensitive substring of e-mail or name), `role` (`customer|support_agent|admin`), `per_page` (default 20, **max 50, more is 422**), `cursor` (opaque, from `meta.next_cursor`; malformed → 422). Newest first. Response `{data:[{id,name,email,role,email_verified}], meta:{per_page,next_cursor|null}}`, `Cache-Control: private, no-store`. |

**Token handling (security-critical):**
- Access token lives **in memory only** (zustand, not persisted). Never `localStorage`/`sessionStorage`/cookies you set yourself.
- On app boot: attempt silent `POST /auth/refresh`; show a branded splash during it; 401 means "anonymous", not an error.
- Proactive refresh at ~75% of `expires_in`; also reactive: on a 401 from any authenticated call, refresh once and replay the request once; a second 401 → logout.
- **Single-flight refresh** inside a tab (one shared promise) and **across tabs** with the Web Locks API (`navigator.locks.request('aghigh-refresh', …)`) plus a `BroadcastChannel('aghigh-auth')` that shares the new access token, the logout event and the login event with other tabs. On `refresh-token-conflict`, wait ~1.2 s and retry once (the other tab has rotated); never clear anything.
- Logout from any tab logs out all tabs. Idle state: when the tab regains visibility, check token expiry and refresh if needed.
- Route guards by role (`customer`, `support_agent`, `admin`) in router `beforeLoad`; unauthenticated users are redirected to `/login?redirect=<path>` (validate redirect is same-origin relative; open-redirect safe).

### 3.3 Catalog (public, cached, per-IP limiter 300/min)
- `GET /products` query: `category`(uuid, exact membership), `q`(3–100 chars, trimmed), `min_price`,`max_price`(non-negative integers, min≤max), `sort ∈ newest|price_asc|price_desc`, `per_page`(default 20, **max 50, larger is 422**), `cursor`(opaque). Response `{data:[Product], meta:{per_page, next_cursor|null}}`. There is **no total count**. A cursor is bound to sort+filters+page size: when any of them changes, drop the cursor and the cached pages. A bad cursor → 400 → restart the list from page 1 silently.
- `Product`: `id, sku, name, slug, description, price_minor, currency, category{id,name,slug}, primary_image|null`. Detail (`GET /products/{uuid-or-slug}`) adds `images[]`. `Image`: `id, url, path, width, height, position, alt`. Draft/archived products are 404 publicly.
- `GET /categories` → `{data:[{id,name,slug,position,children:[…]}]}` (tree).
- Responses carry `Cache-Control: public, max-age=30, stale-while-revalidate=60` and a weak ETag; set Query `staleTime` ≈ 30 s and let the browser handle 304.
- Image URLs may point to a host that does not resolve in development: always render with an `onError` fallback (generated gradient + product initial), explicit `width/height`/`aspect-ratio` to prevent layout shift, `loading="lazy"` below the fold, `fetchpriority="high"` for the LCP image.

### 3.4 Ordering (auth required; `Cache-Control: no-store`)
- `POST /orders` header **`Idempotency-Key`** (16–64 chars `[A-Za-z0-9_-]`; a UUID is fine), body `{items:[{product_id, quantity}]}`. Max 20 items, quantity 1–10, each product once. **Never send prices.** → **201** `{data: Order}` + `Location`; a replay with the same key and payload returns the stored response with header `Idempotency-Replayed: true`. Errors: 409 `out-of-stock` with `product_ids` (stores nothing), 422 `idempotency-key-reuse` (same key, different payload), 422 validation, 429 (pre-auth per-IP and per-user limiter, plus a concurrency cap), 503.
- `GET /orders?per_page&cursor&status` (keyset, newest first, per_page max 50) → `{data:[Order], meta:{per_page,next_cursor}}`.
- `GET /orders/{id}`; someone else's order is a 404.
- `POST /orders/{id}/cancel` → `{data: Order}`; allowed from `pending|reserved`; `paid|cancelled|expired|fulfilled` → 409 `invalid-order-transition`.
- `Order`: `id, status, total_minor, currency, version, items[{product_id, product_name|null, quantity, unit_price_minor, line_total_minor, currency}], expires_at|null, created_at, updated_at`. **Items carry `product_name`, a snapshot of the catalog name at order time** (it does not change if the product is renamed later). It is `null` for orders placed before this field existed and for idempotent replays of such older stored responses, so treat it as optional. There is still no image on the item.
- Status machine: `pending → reserved → paid → fulfilled`; `cancelled` (from pending/reserved, or from paid via refund path with no HTTP route); `expired` (from reserved when `expires_at` passes; reservation TTL default 900 s).
- **Payment is automatic.** There is no "pay" endpoint: after the order is `reserved`, a background saga charges a FakeGateway (about 2% declines, 1% timeouts by design) and moves the order to `paid` (or `cancelled`/stays reserved while retrying with backoff). The frontend must therefore **poll** `GET /orders/{id}` while the status is non-terminal (every 2 s for 30 s, then 5 s, then 15 s; pause when the tab is hidden; stop on terminal status) and animate the transitions live. No card form, no address form, no coupons: the backend has none.
- **Checkout idempotency discipline:** generate the `Idempotency-Key` when the user opens checkout and persist it with a hash of the cart in `sessionStorage`; on network failure/timeout/5xx retry with the **same** key and payload; generate a new key only when the cart content changes or after a definitive success/409. Double-click and double-submit must be impossible (disable + in-flight guard).
- Display name of an order line: `product_name` when present; otherwise (legacy rows) `useQueries` on `GET /products/{id}` for name and image; otherwise the `{name, slug, image}` snapshot stored at checkout time in `localStorage` (`aghigh.orderSnapshots`, capped); otherwise "Unavailable product". Images always come from the product lookup or the local snapshot, so keep the snapshot for image/slug even though the name is now server-side.

### 3.5 Inventory admin (admin only)
- `GET /admin/inventory/{productId}` → `{data:{product_id, initial, available, reserved, sold}}` (zeros if no stock row).
- `PUT /admin/inventory/{productId}` `{quantity:int>=0}` → same shape; 422 `stock-below-allocated` if available would become negative.

### 3.6 Catalog admin (admin only, per-user limiter 120/min)
- `GET /admin/products` (admin only; 403 before validation; `private, no-store`, never cached): products in **any** status. Query: `status` (`draft|active|archived`, else 422), `category` (uuid), `q` (3–100 chars, literal case-insensitive substring of name or SKU), `per_page` (default 20, above the catalog maximum, 50, is 422), `cursor` (opaque, from `meta.next_cursor`; malformed → 422). Newest first. Response `{data:[AdminProduct], meta:{per_page,next_cursor|null}}` where `AdminProduct` is the product shape of `GET /admin/products/{id}` without `images` (it has `primary_image`, plus `status` and `category_id`).
- `POST /admin/products`: `category_id`(existing uuid), `sku` (uppercase ASCII letters/digits and `._-`), `name`, `slug` (lowercase kebab-case), `price_minor` (positive integer), `currency` (must equal the catalog currency), `description?` (≤20000), `status?` (default `draft`), `images?` (≤ configured max; each `{path(relative, ≤500, no scheme/query/traversal), width 1..20000, height 1..20000, position 0..1000000 distinct, alt 1..250}`) → 201.
- `PATCH /admin/products/{id}` partial; `images` replaces the whole set (omit = keep, `[]` = clear). `GET /admin/products/{id}` any status.
- Status transitions: draft↔active, any→archived, **archived→active is rejected** (archived→draft→active). Enforce this in the UI by only offering legal transitions.
- `POST /admin/categories` `{name(≤160), slug(kebab), position?, parent_id?}`; `PATCH /admin/categories/{id}`; cycle/depth violations are 422 (show the server message, revert optimistic reorder).
- `PATCH /admin/...` and `PUT` use the same problem+json errors; 403 for non-admin.

### 3.7 Chat (Reverb WebSocket + REST). REST is the source of truth; sockets only notify.
All REST routes are under `/api/v1`, require auth, and are `no-store`.

| Method | Path | Who / notes |
|---|---|---|
| POST | `/conversations` | customer; **201** new, **200** when an open one already exists. |
| GET | `/conversations` | customer: own; support_agent: assigned to me; admin: none. keyset `cursor`, `per_page`, `status`; each item has `unread`. |
| POST | `/conversations/{id}/messages` | `{body(1..2000 characters, counted by Unicode characters), client_message_id}` where `client_message_id` is 16–64 of `[A-Za-z0-9_-]` (e.g. `cm_` + nanoid). **201** new, **200** replay (header `Idempotency-Replayed: true`). Allowed for customer (waiting/claimed) and the assigned agent (claimed). Limiter 60/min. |
| GET | `/conversations/{id}/messages` | newest first with `before_seq` for scrollback; or ascending gap-fill `?after_seq=N&limit=` (default 50, **max 200, more is 422**) → `meta:{has_more, last_seq}`. |
| POST | `/conversations/{id}/read` | `{last_read_seq?}` (never backwards). Limiter 120/min. |
| POST | `/conversations/{id}/typing` | 202 `{broadcast: bool}`; limiter 60/min; send at most once per 3 s while typing. |
| POST | `/conversations/{id}/close` | customer, or assigned agent. |
| POST | `/conversations/{id}/release` | assigned agent; returns it to the queue. |
| POST | `/support/queue/claim` | support_agent; **200** with a conversation or **204** when the queue is empty. 409 `agent-capacity`. |
| POST | `/presence/heartbeat` | `{socket_id?}`; limiter 12/min → send every ~30 s while connected (a socket slot lives 120 s). |
| GET | `/presence` | customers get `agents_online`; agents/admins also `online_user_ids`. |

Chat problem slugs: 404 `not-found` (unknown/foreign conversation, same answer), 403 `forbidden`, 409 `conversation-closed`, 409 `client-message-id-reuse`, 409 `conversation-not-claimed`, 409 `agent-capacity`, 422 validation, 429, 503 `chat-queue-unavailable` / `rate-limit-unavailable`.

Wire shapes: `Conversation {id, status: waiting|claimed|closed, customer_id, assigned_agent_id|null, last_seq, created_at, updated_at, closed_at|null, unread?}`; `Message {id, conversation_id, seq, sender_id, sender_role, body, client_message_id, created_at, server_time?}`. **`body` is raw text: render it as text only (React escaping), never `dangerouslySetInnerHTML`, linkify safely with `rel="noopener noreferrer nofollow"` if at all.** The API exposes no display names for chat participants: show role labels ("You", "Support") and for agents the short id.

WebSocket (Echo):
```ts
new Echo({
  broadcaster: 'reverb',
  key: env.VITE_REVERB_APP_KEY,
  wsHost: env.VITE_REVERB_HOST,
  wsPort: Number(env.VITE_REVERB_PORT),
  wssPort: Number(env.VITE_REVERB_PORT),
  forceTLS: env.VITE_REVERB_SCHEME === 'https',
  enabledTransports: ['ws', 'wss'],
  // MUST be absolute: the SPA is on a different origin than the API.
  authEndpoint: `${env.VITE_API_ORIGIN}/api/broadcasting/auth`,
  auth: { headers: { Authorization: `Bearer ${accessToken}` } },
});
```
- Channels: `private-conversation.{id}` (Echo: `echo.private('conversation.{id}')`) for the owning customer and the assigned agent; `private-agents.queue` (`echo.private('agents.queue')`) for support agents. Admins are denied (403): do not subscribe them.
- Events (listen with a leading dot): `.message.sent` (Message), `.conversation.updated` (Conversation), `.typing` `{conversation_id,user_id,role,expires_in,server_time}`, `.queue.updated` `{conversation_id, action: queued|released|claimed|closed, server_time}`. Clients never whisper/send client events.
- **After every access-token refresh** update `echo.connector.pusher.config.auth.headers` and re-authorize/resubscribe channels (a revoked token does not kick a live socket server-side; short TTL + resubscribe is the mitigation).
- **Reconnect algorithm** (implement as a pure, unit-tested module `chat/reconnect.ts`): on close/error, backoff with full jitter `delay = random(0, min(30 s, 1 s · 2^attempt))`, reset `attempt` after 60 s of stable connection; if the token expires within 60 s or channel auth gave 401, refresh first; resubscribe every channel; for each open conversation call `GET …/messages?after_seq=<last seen>&limit=200` repeatedly until `has_more=false`; merge by `(conversation_id, seq)` (drop duplicates, order by seq); if a live event has `seq > lastSeen + 1`, a broadcast was lost → gap-fill; resend unsent messages with the **same** `client_message_id`. Pusher codes: `4000–4099` do not reconnect (show config error; 4009 = origin not allowed), `4100–4199` backoff, `4200–4299` reconnect immediately, anything else backoff. Channel-auth 403 is final for that channel; 401 → refresh then retry; 429/503 → backoff.
- Message merge/ordering/dedupe is a pure function with property-based tests (fast-check): order independence, idempotence, gap detection.
- Optimistic send: append immediately with state `sending`; on 2xx mark `sent` (replace by server message via `client_message_id`); on failure mark `failed` with Retry (same `client_message_id`); 409 `client-message-id-reuse` → error state, not retry.
- Connection indicator (connected / reconnecting / offline) with animated dot; show "N agents online" from presence.

### 3.8 Not implemented by the backend (do NOT build, do NOT fake)
Payments initiation or card forms, shipping addresses, carts on the server, coupons, reviews, wishlists, notifications inbox, public stock/availability, an admin list of orders, chat participant names. See section 9 for exactly how to degrade.

---

## 4. Information architecture and screens

Public: `/` (home: hero with animated gradient mesh, featured/newest products, category rail), `/products` (catalog), `/products/$slug` (detail), `/login`, `/register`, `/check-email`, `/verify-email`, `/forgot-password`, `/reset-password`.
Customer: `/cart`, `/checkout`, `/orders`, `/orders/$id`, `/account`, chat widget (global).
Support agent: `/support` (console).
Admin: `/admin` (home), `/admin/products`, `/admin/products/new`, `/admin/products/$id`, `/admin/categories`, `/admin/inventory`, `/admin/users`.
System: `/403`, 404, error boundary (shows `request_id`), maintenance/503 screen, config-error screen.

### Catalog page
URL-synced filters (TanStack Router validated search params): `q` (debounced 350 ms, ≥3 chars, cancel stale requests via AbortController), `category` (tree drawer/sidebar), `min_price`/`max_price` (dual slider + inputs, values displayed through the money formatter but sent as minor units), `sort`. Infinite scroll with IntersectionObserver over keyset cursors, with a "Load more" button fallback and scroll-position restoration. Skeletons with shimmer, empty state, error state with retry. Product cards: image with hover zoom, price with tabular numerals, quick-add with a flying-to-cart animation, shared-element transition to the detail page (Motion `layoutId`). Prefetch detail on hover/focus.

### Product detail
Gallery with thumbnails, keyboard navigation, pinch/zoom lightbox, `alt` from the API; sticky buy box on desktop, bottom bar on mobile; quantity stepper bounded 1..10; Add to cart with animated feedback. There is no public stock number: do not show "in stock/out of stock" until a server answer (409 `out-of-stock`) says so.

### Cart (client-only)
zustand store persisted per user id (`aghigh.cart.<userId>` or `anon`), merged on login. Bounds: 20 lines, quantity 10 (from env). Layout-animated lines, animated totals (number tween), undo toast on remove. **Prices in the cart are display snapshots**: on opening cart/checkout refetch each product via `GET /products/{id}`; if price/currency/active changed, show a diff banner and require acknowledgement. Remove lines whose product is now 404.

### Checkout and order tracking
Review step → "Place order" (idempotent, see 3.4). On 201 navigate to `/orders/{id}` with a success animation (SVG path-draw check, no confetti library needed). On 409 `out-of-stock`, highlight the lines in `product_ids` with a shake + message and let the user adjust. Order page: animated vertical timeline (reserved → paid → fulfilled, with cancelled/expired branches), live polling per 3.4, reservation countdown ring from `expires_at` (turns amber under 2 min, red under 30 s; when it passes show "expired" after one more refetch), line items with resolved product info, Cancel button with confirm dialog (only when cancellable), status chip color system. Orders list: status filter chips, infinite scroll, optimistic cancel with rollback.

### Chat (customer)
Floating launcher (bottom, inline-end) with unread badge and presence dot; panel opens with a spring animation. States: no conversation (Start chat → `POST /conversations`, handle 200/201), `waiting` (animated skeleton, "agents online: N", position unknown so no fake queue position), `claimed` (live thread), `closed` (read-only summary + Start new). Thread: virtualized list, day separators (Jalali in fa), grouped bubbles, delivery states (sending / sent / failed-retry), typing indicator (animated dots, auto-expire by `expires_in`), read-state, new-message "jump to latest" pill, character counter against 2000 Unicode characters (`[...text].length`), Shift+Enter newline, Enter send, scroll-back with `before_seq`, `aria-live="polite"` announcements.

### Support console (support_agent)
Three-pane layout (responsive collapse): my conversations (GET /conversations with status tabs, unread badges), active thread, conversation details. Primary action "Take next" (`POST /support/queue/claim`: 200 → open it with a spring animation; 204 → "Queue is empty" empty state; 409 `agent-capacity` → explain). Listen on `private-agents.queue`: on `.queue.updated` pulse a "new conversation waiting" indicator and play an optional soft sound (off by default, user-toggle). Release and Close with confirm dialogs. Keyboard shortcuts (`J/K` navigate, `Ctrl+Enter` send, `Ctrl+Shift+C` claim) listed in a help dialog. Agents cannot list the waiting queue (the API only exposes claim-next): do not pretend otherwise.

### Admin
- **Home:** role-gated links; optional "Open Grafana" button when `VITE_GRAFANA_URL` is set. No invented KPIs.
- **Products:** table (TanStack Table; column visibility, density toggle) fed by `GET /admin/products` with a status tab (all/draft/active/archived), category filter, debounced search (`q`) and keyset infinite loading; row click opens `GET /admin/products/{id}`. Create/edit form with full validation mirroring 3.6, live slug generation, image-set editor (add/remove/reorder with dnd-kit, distinct positions, dimension fields, alt required), status transition control showing only legal transitions, optimistic updates, 422 field-error mapping.
- **Categories:** tree editor with drag-and-drop reorder/re-parent (PATCH `position`/`parent_id`), optimistic with rollback on 422 (cycle/depth).
- **Inventory:** product search (via public list) or paste id → `GET` and `PUT`; show `initial/available/reserved/sold` as an animated stacked bar; set quantity with confirm; 422 `stock-below-allocated` explained.
- **Users:** searchable table from `GET /admin/users` (`q`, role filter, keyset infinite loading); row actions load `GET /users/{id}` and change the role with a confirm dialog that states the audit-logged consequence; cannot demote yourself accidentally (confirm twice).

### Global UX
App shell with responsive nav, mega-category menu, command palette (`Ctrl/Cmd+K`: navigate, search products, switch theme/language, jump to order by id), theme (light/dark/system, no flash on load), language switch with instant RTL/LTR flip, offline banner (`navigator.onLine` + failed-fetch heuristic), global rate-limit banner with countdown, toasts, error boundaries per route, skeletons everywhere data loads, focus management on route change, skip-link.

---

## 5. Visual and motion design direction

Brand: **Aghigh (عقیق, agate)**: warm carnelian/amber accent over calm neutral surfaces, deep ink dark mode, generous whitespace, soft layered shadows, 12–16 px radii, subtle glass only on overlays, a restrained gradient-mesh hero, tabular numerals for money. Build a token system (color, radius, spacing, shadow, motion durations/easings) and a documented component library under `src/shared/ui` (Button, Input, Select, Combobox, Dialog, Drawer, Sheet, Tabs, Tooltip, Badge, Skeleton, Toast, Table, EmptyState, Stepper, Timeline, Countdown, NumberTicker, Avatar, Kbd, ThemeToggle, LanguageSwitch). Build a small Storybook-free `/dev/ui` gallery route (dev only) showing every component in light/dark and RTL/LTR.

Motion language (all disabled or reduced under `prefers-reduced-motion`): spring page/route transitions; staggered list/grid entrance; `layout` animations for cart and reorder; shared-element product transition; animated number tickers for totals; shimmer skeletons; order timeline step "fill" animation on live status change; reservation ring countdown; chat bubbles slide-in with spring; typing dots; presence pulse; connection-state dot; button press micro-interactions; success check path-draw; smooth theme cross-fade. Keep animations GPU-friendly (transform/opacity), never block input, and keep 60 fps on mid-range phones.

---

## 6. Engineering requirements

**Architecture (feature-sliced):**
```
src/
  app/            providers, router setup, query client, error boundary, shell
  routes/         TanStack file routes (thin: compose features)
  features/
    auth/  catalog/  cart/  orders/  chat/  support/  admin/  account/
      api/ (typed clients + zod schemas)  model/ (stores, hooks)  ui/  lib/
  shared/
    api/ (http client, ApiError, problem parser, requestId, retry policy)
    config/ (env)  i18n/ (fa.json, en.json)  ui/ (design system)  lib/ (money, dates, cursor, id, backoff)
  test/           msw handlers, fixtures, setup
e2e/              Playwright specs
```
Strict import boundaries enforced by ESLint (`features/*` may import `shared`, not each other except via explicit public `index.ts`).

**HTTP client:** thin typed wrapper over `fetch` (no axios): base URL, `credentials: 'include'`, JSON, `X-Request-Id`, AbortSignal support, problem+json parsing, 401 refresh-and-replay (once), retry only for idempotent GETs on network error/502/503/504 with jittered backoff (max 2), never auto-retry POST/PATCH/PUT except where an explicit `Idempotency-Key`/`client_message_id` makes it safe. Honor `Retry-After`.

**Money:** one module `shared/lib/money.ts`: `formatMoney(minor, currency, locale)` using `Intl.NumberFormat`; a currency-exponent table (default `IRR` exponent 0, i.e. `price_minor` is displayed as-is as rial; `VITE_CURRENCY_DISPLAY=toman` divides by 10 for display only); all arithmetic in integers (BigInt-safe helpers; values stay below `Number.MAX_SAFE_INTEGER`); never use floating-point on money. Unit-test it. State this assumption in the README so the maintainer can verify it against the backend's ADR.

**Cursor/keyset:** treat cursors as opaque strings; never decode them.

**Accessibility (WCAG 2.2 AA):** semantic landmarks, visible focus, keyboard-operable everything (including dnd with keyboard sensors), `aria-live` for toasts/chat/order status, color-contrast-safe tokens in both themes, form errors linked via `aria-describedby`, reduced motion, 44 px touch targets, RTL-correct icons (mirror directional icons).

**Performance budgets:** route-level code splitting (admin and chat lazy-loaded), initial JS < 180 KB gz for the public catalog route, Lighthouse ≥ 95 performance/accessibility/best-practices on catalog and product pages (report the actual numbers you measure, never invent them), `font-display: swap`, preconnect to API origin, no layout shift from images.

**Security:** no tokens in web storage, strict CSP in the production nginx config (`default-src 'self'; connect-src 'self' <API origin> wss://<API host>; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'`), no `dangerouslySetInnerHTML`, validated redirects, `rel` on external links, `Referrer-Policy`, `Permissions-Policy`, `X-Content-Type-Options`. Never log tokens or full request bodies; Sentry scrubbing of `Authorization`, passwords, emails.

**Resilience:** every screen has loading, empty, error and rate-limited states; every mutation has pending/success/failure UI; offline and 503 handled; WebSocket failure never blocks REST usage (chat falls back to manual refresh and 10 s polling of `after_seq` while the socket is down).

---

## 7. Testing and quality gates

- **Unit (Vitest):** money, backoff/jitter (seeded RNG), reconnect state machine, message merge/dedupe/gap detection (fast-check properties), problem+json parser, redirect validator, idempotency-key persistence, order polling schedule, order status machine, cart store.
- **Component/integration (Testing Library + MSW):** login/refresh/conflict flows, 401-refresh-replay, catalog filters + cursor reset, checkout idempotent retry, 409 out-of-stock UI, order polling to terminal state, chat optimistic send/failure/retry, rate-limit countdown, role guards.
- **E2E (Playwright, against the real running backend via env `E2E_API_URL`, with credentials from `E2E_*` env vars; skip gracefully when absent):** register→verify via Mailpit API→login→browse→cart→checkout→order reaches `paid`; chat customer↔agent in two browser contexts; admin creates a product and sets stock; refresh in two tabs does not log the user out; axe accessibility scan on key pages.
- Dev-only MSW mode (`VITE_USE_MSW=true`) for working without the backend; it must be tree-shaken from production builds.
- Gates: `pnpm typecheck`, `pnpm lint` (zero warnings), `pnpm test`, `pnpm build` must pass. Provide GitHub Actions workflow (`install → typecheck → lint → test → build → upload dist`), plus a Playwright job that is optional/manual.

---

## 8. Packaging

- `Dockerfile` (multi-stage: node build → nginx unprivileged), `nginx.conf` (SPA fallback, gzip/brotli, immutable caching for hashed assets, CSP and security headers, `/healthz`), `docker-compose.web.yml` snippet showing how to run the web container beside the API stack.
- `README.md`: architecture diagram (Mermaid), env table, dev/prod topology and the cookie/same-site requirement, backend env values required (`CORS_ALLOWED_ORIGINS`, `AUTH_FRONTEND_URL`, Reverb allowed origins), how to create the first admin and support agent (`docker compose --env-file .env.docker exec app php artisan identity:make-staff <email> --role=admin|support_agent`, it prompts for the password), scripts, testing guide, accessibility and performance notes (with real measured numbers only), the Known Backend Gaps list from section 9.
- `scripts/`: `gen-types.ts` optional (if `${VITE_API_ORIGIN}/docs/api.json` is reachable, generate OpenAPI types with `openapi-typescript` for cross-checking against the hand-written zod schemas; the zod schemas remain authoritative).

---

## 9. Known backend gaps: build the degraded behavior, keep it swappable, and list them in the README

1. **E-mail verification link.** The backend can redirect a browser opening the e-mailed link to `{AUTH_FRONTEND_URL}/verify-email?status=success|invalid`, but only when `AUTH_VERIFY_REDIRECT=true` (off by default, on in the local `.env.docker`). Build `/verify-email` to handle `?status=success|invalid` and, for deployments where the redirect is off, a "paste the verification link" field that performs `GET` on that exact signed URL (same API origin only) and shows the result. `/check-email` explains the flow and offers resend with a cooldown.
2. **No admin list of orders.** Do not build one. (Admin product and user lists exist; see sections 3.2 and 3.6.)
3. **Legacy order lines have `product_name: null`:** use the lookup and local-snapshot fallbacks from 3.4.
4. **No public stock/availability field:** never display availability; rely on 409 `out-of-stock`.
5. **Chat has no participant names; agents cannot list the waiting queue:** UI as described in section 4.
6. **No orders realtime channel:** polling as in 3.4.
7. **Image host** defaults to `https://cdn.example.com`, which does not resolve: fallback visuals are mandatory.
8. **Currency exponent** for `IRR` is an assumption (see money module).
9. **Token revocation does not close live sockets:** resubscribe after refresh and on logout close the socket and clear all channel state.

---

## 10. Definition of Done checklist (verify each item and report it in your final summary)

- [ ] Every endpoint in section 3 is wired through typed, zod-validated clients; no endpoint outside it is called.
- [ ] All four quality gates pass; no `any`, no TODO, no unused exports.
- [ ] Refresh single-flight (tab + cross-tab), conflict/reuse/origin/503 cases handled and tested.
- [ ] Idempotent checkout survives double-click, reload, and network failure with the same key.
- [ ] Chat survives disconnect, token refresh, lost broadcast and reordering (gap-fill tested).
- [ ] RTL (fa) and LTR (en) both verified visually on every screen; dark and light verified.
- [ ] `prefers-reduced-motion` verified; keyboard-only and screen-reader pass on checkout and chat.
- [ ] README lists assumptions and Known Backend Gaps; `.env.example` complete.

Begin now. First print the final repository tree, then implement according to the delivery protocol in section 0.