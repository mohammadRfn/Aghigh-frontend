# Aghigh Web | عقیق

Persian-first web storefront and staff console for the Laravel [Aghigh API](https://github.com/mohammadRfn/Aghigh) ([project overview](https://github.com/mohammadRfn/Aghigh/blob/main/docs/overview.md)). React 19, TypeScript 6, Vite, file-based TanStack Router, Query, Zustand, Reverb and Zod. All prices supplied by the catalog are integer minor units.

## Run locally

Use Node 24 LTS and the pnpm version pinned in package.json.

```sh
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Open http://localhost:5173. The API runs separately at http://localhost:8000. Use the same hostname on both origins. The browser uses credentialed cross-origin fetch. In production put the SPA and API on the same registrable domain, both HTTPS, with Reverb served over WSS on 443. The refresh cookie is HttpOnly, SameSite=Strict, and scoped to the backend auth routes. Access grants live in tab memory and transit between same-origin tabs through BroadcastChannel.

Set the backend's `CORS_ALLOWED_ORIGINS` and `AUTH_FRONTEND_URL` to the exact SPA origin. Enable `AUTH_VERIFY_REDIRECT=true` and allow the SPA origin in Reverb. Expose request ID, rate limit and idempotency response headers in CORS. Start the staff provisioning command in the backend checkout and enter the password when prompted.

```sh
docker compose --env-file .env.docker exec app php artisan identity:make-staff admin@example.test --role=admin
docker compose --env-file .env.docker exec app php artisan identity:make-staff agent@example.test --role=support_agent
```

## Architecture

```mermaid
flowchart TD
  Browser["Browser"] --> Routes["File routes and role guards"]
  Routes --> Features["Catalog, checkout, chat, lobby, tickets and staff screens"]
  Features --> Query["TanStack Query"]
  Features --> Local["Zustand and per-user cart storage"]
  Query --> Client["Fetch, request IDs and Zod schemas"]
  Client --> API["Laravel JSON API"]
  Features --> Echo["Echo and Reverb"]
  Echo --> Query
```

| Directory | Responsibility |
|---|---|
| src/app and src/routes | Startup, navigation, permissions, shell and route-level splitting |
| src/features/auth and account | Login, email workflows, profile and session rotation |
| src/features/catalog and cart | Catalog search, product gallery, per-user cart and price review |
| src/features/orders | Cart fingerprint, idempotency, order history, cancellation and polling |
| src/features/chat and support | Conversation REST clients, sequence reconciliation, WebSocket notifications and agent desk |
| src/features/lobby | Public lobby room and live server-status panel (`/lobby`, `/status/live`) |
| src/features/tickets | Support tickets: list, detail, creation and the staff view (`/tickets`, `/tickets/summary`, `/tickets/staff-members`) |
| src/features/admin | Product editing, image metadata, category hierarchy, stock and user roles |
| src/shared | Typed environment, network boundary, bilingual dictionaries, formatting and UI |
| src/test and e2e | Vitest, MSW, fast-check and Playwright |
| .github/workflows | Quality gates, dist artifact and manual browser job |

## Environment

All VITE variables are public build inputs. Credentials for E2E tests belong in the test runner environment.

| Variable | Local default | Meaning |
|---|---|---|
| VITE_API_URL | http://localhost:8000/api/v1 | Versioned JSON API |
| VITE_API_ORIGIN | http://localhost:8000 | Signed-link allowlist and broadcast authorization |
| VITE_REVERB_APP_KEY | empty | Public Reverb application key. Empty enables REST chat polling |
| VITE_REVERB_HOST | localhost | Socket hostname |
| VITE_REVERB_PORT | 8000 | Socket port |
| VITE_REVERB_SCHEME | http | Set https for WSS |
| VITE_SENTRY_DSN | empty | Optional Sentry-compatible endpoint |
| VITE_GRAFANA_URL | empty | Optional admin link |
| VITE_ORDER_MAX_ITEMS | 20 | Maximum distinct cart lines |
| VITE_ORDER_MAX_QUANTITY | 10 | Maximum units per line |
| VITE_CURRENCY_DISPLAY | minor | Set toman for display-only conversion of IRR |
| VITE_USE_MSW | false | Dev-only public catalog fixture mode |

## Quality and packaging

```sh
pnpm routes
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm exec playwright install chromium
pnpm e2e
docker compose -f docker-compose.web.yml up --build web
```

Use `pnpm preview` to preview dist. Docker builds static assets on Node and serves them on unprivileged nginx port 8080. The example maps host port 5173. Hashed assets receive immutable caching. SPA documents use revalidation. The container has a /healthz endpoint and supports precompressed Brotli JS/CSS with gzip fallback. Set container variables API_ORIGIN, WS_ORIGIN and, for external error reporting, SENTRY_ORIGIN to the exact permitted origins. Keep them aligned with Vite build arguments.

Vitest exercises session conflict/reuse, 401 replay, API validation, integral currency conversion, cart ownership, price-change acknowledgement, stock rejection, retry keys, order scheduling, chat delivery and sequence merging. Browser tests cover protected checkout, catalog search, keyboard operation, simulated payment progress and axe checks. Set CHROMIUM_PATH for an already-installed Chromium executable.

Live tests run against a dedicated backend. Set E2E_API_URL and optionally E2E_WEB_URL. Provide E2E_CUSTOMER_EMAIL/PASSWORD for cross-tab logout, E2E_AGENT_EMAIL/PASSWORD for two-party chat, and E2E_ADMIN_EMAIL/PASSWORD plus E2E_CATEGORY_ID for product creation and stock changes. The registration test also needs E2E_MAILPIT_URL and a stocked E2E_PRODUCT_SLUG. The chat test assumes an empty waiting queue and an available agent. The payment test observes the real saga, so a simulated gateway decline can cause this success-path test to fail. Missing prerequisites skip the relevant test. Tests create data in the designated test deployment.

The development component gallery is at /dev/ui. Persian uses Vazirmatn, RTL and the Persian calendar. English uses Inter and LTR. The shell supports reduced motion, system/light/dark appearance, focus-managed dialogs and a keyboard command palette. Production builds exclude the MSW worker and mock handlers.

## Backend compatibility

Reviewed backend main at 2dd7619 and the frontend-readiness branch at 1f60b59 (that branch has since been merged into backend main as PR #56). The latter defines the admin product/user collections used by this client. On main, a missing collection shows the server error and an explicit UUID lookup. The contracts remain the source of truth for data displayed in the app.

1. Signed verification links may redirect to /verify-email?status=success or invalid. With redirect disabled, the SPA accepts a signed verification URL on the configured API origin.
2. The backend exposes no admin order collection. Customer order history remains scoped to the caller.
3. Some order responses omit product_name or contain null. Resolve historic names from the order first, then a product lookup, then the bounded local checkout snapshot. Images use the lookup or snapshot.
4. Public products contain no stock counters. Only checkout can identify the specific out-of-stock product IDs.
5. Chat shows role labels and short IDs. Staff claim the next conversation. The API does not expose a waiting-queue listing. Presence may return a boolean, an explicit count, or a degraded null.
6. Orders have no broadcast channel. Pending and reserved orders poll at 2 s for 30 s, 5 s until two minutes, then 15 s. Polling pauses in background tabs and stops on payment or another settled status.
7. The default development image host can fail. Product cards and the gallery use a fixed-aspect-ratio gradient and product initial.
8. IRR has exponent zero for this integration. Toman divides by ten for presentation, preserving the remainder. USD/EUR/GBP use two fractional digits, JPY zero and KWD three. Verify this table against the deployed catalog before extending currency support.
9. Revocation does not terminate an existing socket. Token rotation rebuilds Echo and subscriptions, logout unmounts private channels, and REST reconciles the message sequence. REST remains usable with no Reverb key.

Checkout does not collect addresses, payment cards or discount codes. Payment is initiated by the order saga on the server.

## Tooling changes

The existing skeleton and route paths were retained. package.json and the lockfile pin resolved dependencies and add Radix surfaces, compiler integration, import sorting, axe and pre-commit tooling. vite.config.ts adds bootstrap preloads, compiler support and dev-worker exclusion. The ESLint configuration enables strict type-aware rules, sorted imports and feature boundaries. The environment schema adds dev mock mode and checks API-origin consistency. Playwright, deployment files and CI were added alongside the existing scripts.

## Release verification (initial delivery)

These figures describe the initial delivery. The lobby and ticketing features were added afterwards and this section was not updated for them.

The four package gates passed on Node 24. Vitest passed 30 cases. Playwright passed five browser scenarios against controlled responses. Four live-backend workflows were skipped because this environment had no running API, Mailpit or staff credentials. Container startup was not exercised.

A Chromium fixture run covered 24 routes in four combinations: Persian mobile and English desktop, each in light and dark mode with reduced motion. All 96 renders completed without a page exception or horizontal overflow. Automated axe scans and keyboard checks cover selected flows. Screen reader acceptance still requires a manual session.

Mobile Lighthouse 13.6 measurements against the local production preview used four fixture products without images. The catalog loaded approximately 176 kB of gzipped JavaScript. Re-measure with deployed product images, production latency and the actual CDN before release.

| Page | Performance | Accessibility | Best practices |
| --- | ---: | ---: | ---: |
| Catalog | 84 | 100 | 96 |
| Product detail | 87 | 100 | 96 |

Both pages remain below the performance target of 95.

<details>
<summary>Application and delivery file tree</summary>

```text
.github/workflows/web.yml
.husky/pre-commit
Dockerfile
docker-compose.web.yml
e2e/README.md
e2e/checkout.spec.ts
e2e/live.spec.ts
e2e/store.spec.ts
nginx.conf
playwright.config.ts
public/mockServiceWorker.js
public/theme.js
src/app/Application.tsx
src/app/Palette.tsx
src/app/README.md
src/app/Shell.tsx
src/app/guards.ts
src/features/account/README.md
src/features/account/ui/Account.tsx
src/features/admin/README.md
src/features/admin/api/admin.ts
src/features/admin/ui/Admin.tsx
src/features/admin/ui/CategoryTree.tsx
src/features/auth/README.md
src/features/auth/index.ts
src/features/auth/model/session.ts
src/features/auth/ui/Auth.tsx
src/features/cart/README.md
src/features/cart/index.ts
src/features/cart/model/store.ts
src/features/cart/ui/Bag.tsx
src/features/catalog/README.md
src/features/catalog/api/catalog.ts
src/features/catalog/index.ts
src/features/catalog/ui/CategoryMenu.tsx
src/features/catalog/ui/Lightbox.tsx
src/features/catalog/ui/PriceRange.tsx
src/features/catalog/ui/Storefront.tsx
src/features/chat/README.md
src/features/chat/api/chat.ts
src/features/chat/index.ts
src/features/chat/model/socket.ts
src/features/chat/reconnect.ts
src/features/chat/ui/Console.tsx
src/features/chat/ui/Transcript.tsx
src/features/orders/README.md
src/features/orders/api/orders.ts
src/features/orders/index.ts
src/features/orders/lib/checkout.ts
src/features/orders/ui/Orders.tsx
src/features/support/README.md
src/features/support/ui/Support.tsx
src/main.tsx
src/routeTree.gen.ts
src/routes/403.tsx
src/routes/__root.tsx
src/routes/account.tsx
src/routes/admin/categories.tsx
src/routes/admin/index.tsx
src/routes/admin/inventory.tsx
src/routes/admin/products/$id.tsx
src/routes/admin/products/index.tsx
src/routes/admin/products/new.tsx
src/routes/admin/users.tsx
src/routes/cart.tsx
src/routes/check-email.tsx
src/routes/checkout.tsx
src/routes/dev/ui.tsx
src/routes/forgot-password.tsx
src/routes/index.tsx
src/routes/login.tsx
src/routes/orders/$id.tsx
src/routes/orders/index.tsx
src/routes/products/$slug.tsx
src/routes/products/index.tsx
src/routes/register.tsx
src/routes/reset-password.tsx
src/routes/support.tsx
src/routes/verify-email.tsx
src/shared/api/README.md
src/shared/api/http.ts
src/shared/config/README.md
src/shared/config/env.test.ts
src/shared/config/env.ts
src/shared/i18n/README.md
src/shared/i18n/en.json
src/shared/i18n/fa.json
src/shared/i18n/index.ts
src/shared/lib/README.md
src/shared/lib/form.ts
src/shared/lib/money.ts
src/shared/lib/redirect.ts
src/shared/lib/theme.ts
src/shared/ui/DialogSurface.tsx
src/shared/ui/README.md
src/shared/ui/Toast.tsx
src/shared/ui/ToastHost.tsx
src/shared/ui/Tooltip.tsx
src/shared/ui/controls.tsx
src/shared/ui/feedback.tsx
src/styles/index.css
src/test/auth.test.ts
src/test/browser.ts
src/test/chat.test.tsx
src/test/checkout.test.tsx
src/test/contract.test.ts
src/test/setup.ts
src/vite-env.d.ts
```
</details>
