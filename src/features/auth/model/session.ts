import { z } from 'zod';
import { create } from 'zustand';

import { api, ApiError, bindSession, data, notice } from '@/shared/api/http';
export const role = z.enum(['customer', 'support_agent', 'admin']);
export const person = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  role,
  email_verified: z.boolean(),
});
export type Person = z.infer<typeof person>;
const grant = z.object({
  access_token: z.string().min(1),
  token_type: z.literal('Bearer'),
  expires_in: z.int().positive(),
});
const ticket = z.object({ token: z.string(), expiresAt: z.number(), issued: z.number() });
type Ticket = z.infer<typeof ticket>;
export const useSession = create<{ grant: Ticket | null; user: Person | null }>(() => ({
  grant: null,
  user: null,
}));
const channel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('aghigh-auth') : null;
export const identityEvents = new EventTarget();
let timer: ReturnType<typeof setTimeout>;
let generation = 0;
let flight: Promise<void> | undefined;
function clear(broadcast = true) {
  generation++;
  clearTimeout(timer);
  useSession.setState({ grant: null, user: null });
  identityEvents.dispatchEvent(new Event('logout'));
  if (broadcast) channel?.postMessage({ type: 'logout' });
}
function accept(g: Ticket) {
  clearTimeout(timer);
  useSession.setState({ grant: g });
  timer = setTimeout(
    () => {
      void refresh().catch(() => {});
    },
    Math.max(1000, (g.expiresAt - Date.now()) * 0.75),
  );
}
export async function profile() {
  const g = generation;
  const { data: user } = await api('/me', data(person), { auth: true });
  if (g === generation) useSession.setState({ user });
  return user;
}
function receive(g: z.infer<typeof grant>, type: 'refresh' | 'login') {
  const issued = Date.now();
  const t = { token: g.access_token, issued, expiresAt: issued + 1000 * g.expires_in };
  accept(t);
  channel?.postMessage({ type, grant: t });
}
channel?.addEventListener('message', (e: MessageEvent<unknown>) => {
  const parsed = z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('logout') }),
      z.object({ type: z.enum(['login', 'refresh']), grant: ticket }),
    ])
    .safeParse(e.data);
  if (!parsed.success) return;
  const msg = parsed.data;
  if (msg.type === 'logout') {
    clear(false);
    return;
  }
  if (msg.type === 'login') clear(false);
  accept(msg.grant);
  if (!useSession.getState().user) void profile().catch(() => {});
});
export function refresh() {
  if (flight) return flight;
  const previous = useSession.getState().grant;
  const g = generation;
  const perform = async () => {
    if (g !== generation || useSession.getState().grant !== previous) return;
    for (let n = 0; ; n++) {
      try {
        const result = await api('/auth/refresh', grant, { method: 'POST' });
        if (g === generation) receive(result, 'refresh');
        return;
      } catch (e) {
        if (e instanceof ApiError && e.slug === 'refresh-token-conflict') {
          if (n) throw e;
          await new Promise((r) => setTimeout(r, 1200));
          if (useSession.getState().grant !== previous || g !== generation) return;
          continue;
        }
        if (
          e instanceof ApiError &&
          e.status === 401 &&
          g === generation &&
          (previous || e.slug === 'refresh-token-reused')
        )
          clear();
        throw e;
      }
    }
  };
  flight = (
    typeof navigator.locks !== 'undefined'
      ? navigator.locks.request('aghigh-refresh', perform)
      : perform()
  ).finally(() => {
    flight = undefined;
  });
  return flight;
}
export async function login(email: string, password: string) {
  const result = await api('/auth/login', grant, { method: 'POST', body: { email, password } });
  clear(false);
  receive(result, 'login');
  return profile();
}
export async function logout() {
  await api('/auth/logout', notice, { method: 'POST', auth: true });
  clear();
}
export async function boot() {
  try {
    await refresh();
    if (useSession.getState().grant) await profile();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && e.slug !== 'refresh-token-conflict') return;
    throw e;
  }
}
bindSession({
  generation: () => generation,
  token: () => useSession.getState().grant?.token ?? null,
  refresh,
  clear,
});
document.addEventListener('visibilitychange', () => {
  const g = useSession.getState().grant;
  if (document.visibilityState === 'visible' && g && g.expiresAt < Date.now() + 60000)
    void refresh().catch(() => {});
});
