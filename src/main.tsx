import './styles/index.css';
import './styles/polish.css';
import './styles/polish.css';
import './styles/tickets.css';

import { createRoot } from 'react-dom/client';
const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
const app = createRoot(root);
async function start() {
  if (location.pathname === '/' || location.pathname.startsWith('/products'))
    void import('./features/catalog/ui/Storefront').catch(() => {});
  const [{ env }, { Application }] = await Promise.all([
    import('./shared/config/env'),
    import('./app/Application'),
  ]);
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = env.VITE_API_ORIGIN;
  document.head.append(link);
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MSW === 'true') {
    const { worker } = await import('./test/browser');
    await worker.start();
  }
  if (env.VITE_SENTRY_DSN) {
    const S = await import('@sentry/react');
    const { traffic } = await import('./shared/api/http');
    traffic.addEventListener('failure', (e) => {
      const { slug, requestId, status } = (
        e as CustomEvent<{ slug: string; requestId: string; status: number }>
      ).detail;
      S.captureMessage(slug, { tags: { request_id: requestId, status } });
    });
    S.init({
      dsn: env.VITE_SENTRY_DSN,
      beforeSend(event, hint) {
        const err: unknown = hint.originalException;
        return {
          type: event.type,
          event_id: event.event_id ?? crypto.randomUUID().replaceAll('-', ''),
          level: event.level ?? 'error',
          message: 'Application error',
          tags:
            err &&
            typeof err === 'object' &&
            'requestId' in err &&
            typeof err.requestId === 'string'
              ? { request_id: err.requestId }
              : event.tags?.request_id
                ? { request_id: event.tags.request_id }
                : {},
        };
      },
    });
  }
  app.render(<Application />);
}
void start().catch(() => {
  app.render(
    <main role="alert">
      <h1>خطا در راه اندازی عقیق</h1>
      <p>تنظیمات محیط و دسترسی به فایل های برنامه را بررسی کنید.</p>
      <button
        onClick={() => {
          location.reload();
        }}
      >
        تلاش دوباره
      </button>
    </main>,
  );
});
