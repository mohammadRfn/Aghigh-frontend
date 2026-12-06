import { z } from 'zod';

import { env } from '../config/env';
const problem = z.looseObject({
  type: z.string().optional(),
  detail: z.string().optional(),
  request_id: z.string().optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
  product_ids: z.array(z.string()).optional(),
});
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly slug: string,
    readonly requestId: string,
    readonly detail = '',
    readonly errors: Record<string, string[]> = {},
    readonly extensions: Record<string, unknown> = {},
    readonly retryAfter = 0,
  ) {
    super(slug);
    if (status >= 500 || slug === 'schema-mismatch')
      traffic.dispatchEvent(new CustomEvent('failure', { detail: { slug, requestId, status } }));
  }
}
export const traffic = new EventTarget();
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
export function parseProblem(response: Response, body: unknown, id: string) {
  const p = problem.safeParse(body).data;
  const retry = response.headers.get('Retry-After');
  const seconds =
    retry === null
      ? 0
      : /^\d+$/.test(retry)
        ? Number(retry)
        : Math.max(0, (Date.parse(retry) - Date.now()) / 1000) || 0;
  return new ApiError(
    response.status,
    p?.type?.split('/').filter(Boolean).pop() || 'http-' + String(response.status),
    response.headers.get('X-Request-Id') || p?.request_id || id,
    response.status >= 500 ? '' : p?.detail,
    response.status >= 500 ? {} : p?.errors,
    response.status >= 500 ? {} : p,
    seconds,
  );
}
interface SessionAdapter {
  generation: () => number;
  token: () => string | null;
  refresh: () => Promise<unknown>;
  clear: () => void;
}
let session: SessionAdapter | undefined;
export const bindSession = (s: SessionAdapter) => {
  session = s;
};
interface Options {
  method?: 'POST' | 'GET' | 'PUT' | 'PATCH';
  body?: unknown;
  auth?: boolean;
  key?: string;
  signal?: AbortSignal | undefined;
}
export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  options: Options = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const generation = options.auth ? session?.generation() : undefined;
  let replayed = false;
  let retries = 0;
  for (;;) {
    const id = crypto.randomUUID();
    if (options.auth && session?.generation() !== generation)
      throw new ApiError(401, 'unauthenticated', id);
    const headers: Record<string, string> = { Accept: 'application/json', 'X-Request-Id': id };
    const token = options.auth ? session?.token() : null;
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.key) headers['Idempotency-Key'] = options.key;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    let response: Response;
    try {
      response = await fetch(env.VITE_API_URL + path, {
        method,
        headers,
        credentials: 'include',
        redirect: 'error',
        ...(options.auth ? { cache: 'no-store' } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
    } catch (err) {
      if (options.signal?.aborted) throw err;
      if (method === 'GET' && retries++ < 2) {
        await pause(Math.random() * 300 * 2 ** retries);
        continue;
      }
      traffic.dispatchEvent(new Event('offline'));
      throw new ApiError(0, 'offline', id);
    }
    traffic.dispatchEvent(new Event('online'));
    const raw: unknown = response.status === 204 ? null : await response.json().catch(() => null);
    if (options.auth && session?.generation() !== generation)
      throw new ApiError(401, 'unauthenticated', id);
    if (response.ok) {
      const parsed = schema.safeParse(raw);
      if (parsed.success) return parsed.data;
      throw new ApiError(
        response.status,
        'schema-mismatch',
        response.headers.get('X-Request-Id') || id,
      );
    }
    const e = parseProblem(response, raw, id);
    if (response.status === 429)
      traffic.dispatchEvent(
        new CustomEvent('limit', { detail: Date.now() + 1000 * (e.retryAfter || 1) }),
      );
    if (response.status === 401 && options.auth && session) {
      if (!replayed) {
        replayed = true;
        if (session.token() === token) await session.refresh();
        continue;
      }
      session.clear();
    }
    if (method === 'GET' && [502, 503, 504].includes(e.status) && retries++ < 2) {
      await pause(Math.max(e.retryAfter * 1000, Math.random() * 300 * 2 ** retries));
      continue;
    }
    throw e;
  }
}
export const data = <T>(s: z.ZodType<T>) => z.object({ data: s });
export const page = <T>(s: z.ZodType<T>) =>
  z.object({
    data: z.array(s),
    meta: z.object({ per_page: z.int(), next_cursor: z.string().nullable() }),
  });
export function search(params: Record<string, string | number | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') q.set(k, String(v));
  return q.size ? '?' + q.toString() : '';
}
export const notice = z.object({ message: z.string() });
