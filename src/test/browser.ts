import { http, HttpResponse } from 'msw';
import { setupWorker } from 'msw/browser';

import { env } from '@/shared/config/env';
const base = env.VITE_API_URL;
export const worker = setupWorker(
  http.post(base + '/auth/refresh', () =>
    HttpResponse.json({ type: 'unauthenticated', status: 401 }, { status: 401 }),
  ),
  http.get(base + '/categories', () => HttpResponse.json({ data: [] })),
  http.get(base + '/products', () =>
    HttpResponse.json({ data: [], meta: { per_page: 20, next_cursor: null } }),
  ),
);
