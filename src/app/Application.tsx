import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';

import { boot, identityEvents, useSession } from '@/features/auth';
import { cartOwner } from '@/features/cart';
import { useText } from '@/shared/i18n';
import { ErrorBox, Loading } from '@/shared/ui/feedback';

import { routeTree } from '../routeTree.gen';
const QueryTools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
    )
  : null;
const qc = new QueryClient({
  defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
});
const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultViewTransition: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  defaultErrorComponent: ({ error, reset }) => <ErrorBox error={error} retry={reset} />,
  defaultNotFoundComponent: Missing,
});
function Missing() {
  const t = useText();
  return (
    <section>
      <h1>404</h1>
      <p>{t('Page not found')}</p>
      <a href="/">{t('Home')}</a>
    </section>
  );
}
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
identityEvents.addEventListener('logout', () => {
  void qc.cancelQueries();
  qc.clear();
  cartOwner('anon');
  void router.invalidate();
});
useSession.subscribe((s, prev) => {
  if (s.user?.id !== prev.user?.id) {
    cartOwner(s.user?.id ?? 'anon');
    void router.invalidate();
  }
});
export function Application() {
  const [ready, setReady] = useState(false),
    [error, setError] = useState<unknown>(),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void boot()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((e: unknown) => {
        if (active) setError(e);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (!ready)
    return (
      <div className="splash">
        <b>عقیق</b>
        {error ? (
          <ErrorBox
            error={error}
            retry={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <Loading />
        )}
      </div>
    );
  return (
    <QueryClientProvider client={qc}>
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
        {QueryTools && (
          <Suspense>
            <QueryTools initialIsOpen={false} />
          </Suspense>
        )}
      </MotionConfig>
    </QueryClientProvider>
  );
}
