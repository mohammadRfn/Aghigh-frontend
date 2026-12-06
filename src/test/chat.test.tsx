import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { useSession } from '@/features/auth';
import { Console } from '@/features/chat';
import { ApiError, traffic } from '@/shared/api/http';
import { env } from '@/shared/config/env';
import { ErrorBox } from '@/shared/ui/feedback';
const id = '01900000-0000-7000-8000-000000000001',
  base = env.VITE_API_URL;
const conversation = {
  id,
  status: 'claimed',
  customer_id: id,
  assigned_agent_id: id,
  last_seq: 0,
  created_at: '2026-12-03T08:00:00Z',
  updated_at: '2026-12-03T08:00:00Z',
  closed_at: null,
  unread: 0,
};
const server = setupServer(
  http.get(base + '/presence', () => HttpResponse.json({ data: { agents_online: true } })),
  http.get(base + '/conversations', () =>
    HttpResponse.json({ data: [conversation], meta: { per_page: 20, next_cursor: null } }),
  ),
  http.get(base + '/conversations/' + id + '/messages', () =>
    HttpResponse.json({ data: [], meta: { has_more: false, last_seq: 0 } }),
  ),
  http.post(base + '/conversations/' + id + '/typing', () =>
    HttpResponse.json({ data: { broadcast: false } }),
  ),
  http.post(base + '/conversations/' + id + '/read', () =>
    HttpResponse.json({ data: { last_read_seq: 1 } }),
  ),
);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  useSession.setState({
    user: { id, email: 'qa@example.test', name: 'QA', role: 'support_agent', email_verified: true },
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
it('retains the client message identifier on manual retry', async () => {
  const ids: string[] = [];
  server.use(
    http.post(base + '/conversations/' + id + '/messages', async ({ request }) => {
      const raw: unknown = await request.json();
      if (
        !raw ||
        typeof raw !== 'object' ||
        !('client_message_id' in raw) ||
        typeof raw.client_message_id !== 'string'
      )
        throw Error('Missing client_message_id');
      ids.push(raw.client_message_id);
      return ids.length === 1
        ? HttpResponse.error()
        : HttpResponse.json({
            data: {
              ...conversation,
              id,
              conversation_id: id,
              seq: 1,
              sender_id: id,
              sender_role: 'support_agent',
              body: 'سلام',
              client_message_id: ids[0],
            },
          });
    }),
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Console agent />
    </QueryClientProvider>,
  );
  const input = await screen.findByLabelText('پیام');
  await userEvent.type(input, 'سلام{Enter}');
  const retry = await screen.findAllByRole('button', { name: 'تلاش دوباره' });
  const button = retry.at(-1);
  if (!button) throw Error('Missing retry');
  await userEvent.click(button);
  await waitFor(() => {
    expect(ids).toHaveLength(2);
  });
  expect(ids[0]).toBe(ids[1]);
});
it('disables retry until the server cooldown expires', async () => {
  render(<ErrorBox error={new ApiError(429, 'too-many-requests', 'request')} retry={() => {}} />);
  traffic.dispatchEvent(new CustomEvent('limit', { detail: Date.now() + 300 }));
  const button = screen.getByRole('button', { name: 'تلاش دوباره' });
  await waitFor(() => {
    expect(button).toBeDisabled();
  });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
});
