import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';

import { login, refresh, useSession } from '@/features/auth';
import { api, notice } from '@/shared/api/http';
import { env } from '@/shared/config/env';
const base = env.VITE_API_URL;
const server = setupServer();
const token = (access_token: string) => ({ access_token, token_type: 'Bearer', expires_in: 600 });
const problem = (slug: string, status: number) =>
  HttpResponse.json({ type: 'https://api/problems/' + slug, status }, { status });
beforeAll(() => {
  server.listen();
});
afterEach(() => {
  server.resetHandlers();
  useSession.setState({ grant: null, user: null });
});
afterAll(() => {
  server.close();
});
it('coalesces refresh and shares the resulting in-memory token', async () => {
  let calls = 0;
  server.use(
    http.post(base + '/auth/refresh', () => {
      calls++;
      return HttpResponse.json(token('new'));
    }),
  );
  await Promise.all([refresh(), refresh(), refresh()]);
  expect(calls).toBe(1);
  expect(useSession.getState().grant?.token).toBe('new');
  expect(JSON.stringify(localStorage)).not.toContain('new');
});
it('retries a rotation conflict once', async () => {
  let n = 0;
  server.use(
    http.post(base + '/auth/refresh', () =>
      n++ === 0 ? problem('refresh-token-conflict', 401) : HttpResponse.json(token('winner')),
    ),
  );
  await refresh();
  expect(n).toBe(2);
  expect(useSession.getState().grant?.token).toBe('winner');
});
it.each([
  ['refresh-token-reused', 401, false],
  ['origin-not-allowed', 403, true],
  ['rate-limit-unavailable', 503, true],
] as const)('handles %s', async (slug, status, preserve) => {
  useSession.setState({ grant: { token: 'previous', issued: 1, expiresAt: 999999 } });
  server.use(http.post(base + '/auth/refresh', () => problem(slug, status)));
  await expect(refresh()).rejects.toMatchObject({ status, slug });
  expect(!!useSession.getState().grant).toBe(preserve);
});
it('refreshes and replays an authenticated read exactly once with a new request ID', async () => {
  const ids = new Set<string | null>();
  let calls = 0;
  server.use(
    http.get(base + '/me', ({ request }) => {
      ids.add(request.headers.get('X-Request-Id'));
      calls++;
      return request.headers.get('Authorization') === 'Bearer valid'
        ? HttpResponse.json({ message: 'ok' })
        : problem('unauthenticated', 401);
    }),
    http.post(base + '/auth/refresh', () => HttpResponse.json(token('valid'))),
  );
  expect(await api('/me', notice, { auth: true })).toEqual({ message: 'ok' });
  expect(calls).toBe(2);
  expect(ids.size).toBe(2);
});
it('reports malformed login responses with the server request ID', async () => {
  server.use(
    http.post(base + '/auth/login', () =>
      HttpResponse.json({ expires_in: 'never' }, { headers: { 'X-Request-Id': 'support-code' } }),
    ),
  );
  await expect(login('user@example.com', 'example-password')).rejects.toMatchObject({
    slug: 'schema-mismatch',
    requestId: 'support-code',
  });
});
