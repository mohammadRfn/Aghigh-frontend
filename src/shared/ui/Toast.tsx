import { lazy, Suspense, useSyncExternalStore } from 'react';
import type * as Sonner from 'sonner';
const bus = new EventTarget();
type Delivery = (lib: typeof Sonner) => void;
const queue: Delivery[] = [];
let active = false;
let deliver: typeof Sonner | undefined;
const Host = lazy(() => import('./ToastHost'));
function notify(
  message: string,
  kind: 'message' | 'success' | 'error',
  options?: Sonner.ExternalToast,
) {
  const show: Delivery = (lib) => {
    lib.toast[kind](message, options);
  };
  if (deliver) show(deliver);
  else queue.push(show);
  active = true;
  bus.dispatchEvent(new Event('show'));
}
export function attachToasts(lib: typeof Sonner) {
  deliver = lib;
  for (const show of queue.splice(0)) show(lib);
  return () => {
    deliver = undefined;
  };
}
export const toast = Object.assign(
  (v: string, options?: Sonner.ExternalToast) => {
    notify(v, 'message', options);
  },
  {
    success: (v: string) => {
      notify(v, 'success');
    },
    error: (v: string) => {
      notify(v, 'error');
    },
  },
);
const subscribe = (fn: () => void) => {
  bus.addEventListener('show', fn);
  return () => {
    bus.removeEventListener('show', fn);
  };
};
export function ToastHost() {
  const show = useSyncExternalStore(subscribe, () => active);
  return show ? (
    <Suspense>
      <Host />
    </Suspense>
  ) : null;
}
