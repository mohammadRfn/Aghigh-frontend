import { type ComponentProps, lazy, Suspense } from 'react';
import { type ReactNode, useEffect, useState } from 'react';

import { ApiError, traffic } from '../api/http';
import { useText } from '../i18n';
const DialogSurface = lazy(() => import('./DialogSurface'));
export function Modal(props: ComponentProps<typeof DialogSurface>) {
  return props.open ? (
    <Suspense>
      <DialogSurface {...props} />
    </Suspense>
  ) : null;
}
export function ErrorBox({
  error,
  retry,
}: {
  error: unknown;
  retry?: (() => unknown) | undefined;
}) {
  const t = useText();
  const wait = useLimit();
  if (!error) return null;
  const e = error instanceof ApiError ? error : null;
  const labels: Record<string, string> = {
    unauthenticated: t('Please sign in again'),
    'refresh-token-reused': t('Your session has ended. Sign in again.'),
    'idempotency-key-reuse': t('The order contents differ from the previous submission.'),
    'invalid-order-transition': t('The order has already changed. Refresh its status.'),
    'not-found': t('This item is unavailable.'),
    forbidden: t('Access denied'),
    'conversation-closed': t('This conversation is closed.'),
    'conversation-not-claimed': t('Claim this conversation before replying.'),
    'client-message-id-reuse': t('This message identifier is already in use.'),
    'client-request-id-reuse': t('This request identifier is already in use.'),
    'ticket-closed': t('This ticket is closed.'),
    'invalid-ticket-transition': t('The ticket has already changed. Refresh it.'),
    'ticket-limit-reached': t('You have too many open tickets. Close or resolve one first.'),
    'already-rated': t('This ticket has already been rated.'),
    'validation-failed': t('Check the highlighted fields.'),
    offline: t('Check your connection and try again.'),
    'invalid-credentials': t('Check your email and password.'),
    'refresh-token-conflict': t('Another tab is renewing your session. Try again.'),
    'origin-not-allowed': t('The API does not allow this origin.'),
    'email-not-verified': t('Verify your email first.'),
    'schema-mismatch': t('Unexpected API response'),
    'agent-capacity': t('Close or release an assigned conversation first.'),
    'out-of-stock': t('Adjust the marked cart items.'),
    'stock-below-allocated': t('Quantity is below allocated stock.'),
  };
  return (
    <section role="alert" className="error">
      <strong>
        {e?.status === 429
          ? t('Please wait') + ' ' + String(wait)
          : e?.status === 503
            ? t('Service temporarily unavailable')
            : labels[e?.slug ?? ''] || e?.detail || t('Unable to complete this request')}
      </strong>
      {e &&
        Object.entries(e.errors).map(([k, v]) => (
          <p key={k}>
            {k} · {v.join(' ')}
          </p>
        ))}
      {e && (
        <button onClick={() => void navigator.clipboard.writeText(e.requestId)}>
          {t('Copy support code')}
        </button>
      )}
      {retry && (
        <button disabled={wait > 0} onClick={() => void retry()}>
          {t('Retry')}
        </button>
      )}
    </section>
  );
}
let until = 0;
traffic.addEventListener('limit', (e) => {
  until = Math.max(until, (e as CustomEvent<number>).detail);
});
export function useLimit() {
  const [seconds, set] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)));
  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    const update = () => {
      const n = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      set(n);
      if (!n) clearInterval(timer);
    };
    const start = () => {
      clearInterval(timer);
      update();
      if (until > Date.now()) timer = setInterval(update, 250);
    };
    start();
    traffic.addEventListener('limit', start);
    return () => {
      clearInterval(timer);
      traffic.removeEventListener('limit', start);
    };
  }, []);
  return seconds;
}
export function Loading() {
  const t = useText();
  return <div role="status" aria-label={t('Loading')} className="skeleton" />;
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
