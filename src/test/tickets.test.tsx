import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { useSession } from '@/features/auth';
import { entry, summary, ticket, TicketDetail } from '@/features/tickets';
import { Board } from '@/features/tickets/ui/Board';
import { env } from '@/shared/config/env';

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
const base = env.VITE_API_URL,
  tid = '01900000-0000-7000-8000-0000000000a1',
  uid = '01900000-0000-7000-8000-000000000001',
  agent = '01900000-0000-7000-8000-000000000002';
const can = {
  reply: true,
  note: false,
  set_status: false,
  set_priority: false,
  assign: false,
  assign_others: false,
  close: true,
  reopen: false,
  rate: false,
};
const customerTicket = {
  id: tid,
  number: 7,
  subject: 'سفارش من نرسیده',
  category: 'order',
  priority: 'normal',
  status: 'open',
  awaiting: 'staff',
  last_seq: 1,
  rating: null,
  rating_comment: null,
  created_at: '2026-12-13T08:00:00.000Z',
  updated_at: '2026-12-13T08:00:00.000Z',
  last_activity_at: '2026-12-13T08:00:00.000Z',
  resolved_at: null,
  closed_at: null,
  closed_by: null,
  can,
};
const staffTicket = {
  ...customerTicket,
  requester_id: uid,
  requester_role: 'customer',
  requester_email: 'buyer@example.test',
  assigned_agent_id: null,
  assigned_agent_email: null,
  first_response_due_at: '2026-12-14T08:00:00.000Z',
  first_responded_at: null,
  overdue: true,
  can: {
    ...can,
    note: true,
    set_status: true,
    set_priority: true,
    assign: true,
    assign_others: true,
  },
};
const message = {
  id: '01900000-0000-7000-8000-0000000000b1',
  ticket_id: tid,
  seq: 1,
  kind: 'message',
  author_role: 'customer',
  from_requester: true,
  body: 'سفارش هفته پیش را ثبت کردم',
  event: null,
  meta: null,
  client_message_id: null,
  created_at: '2026-12-13T08:00:00.000Z',
};
const closedEvent = {
  ...message,
  id: '01900000-0000-7000-8000-0000000000b2',
  seq: 2,
  kind: 'event',
  author_role: 'support_agent',
  from_requester: false,
  body: null,
  event: 'closed',
  meta: { from: 'open', by: 'staff', reason: 'حل شد' },
};
const server = setupServer();
beforeAll(async () => {
  server.listen();
  await i18n.changeLanguage('en');
});
afterAll(() => {
  server.close();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
function as(role: 'customer' | 'support_agent' | 'admin', id = uid) {
  useSession.setState({
    user: { id, email: 'qa@example.test', name: 'QA', role, email_verified: true },
  });
}
function mount(node: ReactNode) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );
}
function serve(view: Record<string, unknown>, entries: unknown[]) {
  server.use(
    http.get(base + '/tickets/' + tid, () => HttpResponse.json({ data: view })),
    http.get(base + '/tickets/' + tid + '/entries', () =>
      HttpResponse.json({ data: entries, meta: { limit: 200, has_more: false, last_seq: 2 } }),
    ),
    http.get(base + '/tickets/staff-members', () =>
      HttpResponse.json({
        data: [{ id: agent, name: 'Agent', email: 'agent@example.test', role: 'support_agent' }],
      }),
    ),
  );
}
it('parses the backend shapes for both views', () => {
  expect(ticket.parse(customerTicket).can?.reply).toBe(true);
  expect(ticket.parse(staffTicket).requester_email).toBe('buyer@example.test');
  expect(() => ticket.parse({ ...customerTicket, status: 'nope' })).toThrow();
  expect(entry.parse(closedEvent).meta).toEqual({ from: 'open', by: 'staff', reason: 'حل شد' });
  const counts = { open: 1, pending: 2, resolved: 3, closed: 4 };
  expect(
    summary.parse({ mine: counts, desk: { ...counts, queue: 1, assigned_to_me: 0, overdue: 2 } })
      .desk?.overdue,
  ).toBe(2);
  expect(summary.parse({ mine: counts, desk: null }).desk).toBeNull();
});
it('shows the requester only what the requester may do', async () => {
  as('customer');
  serve(customerTicket, [message, closedEvent]);
  mount(<TicketDetail id={tid} />);
  expect(await screen.findByText('سفارش هفته پیش را ثبت کردم')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close ticket' })).toBeEnabled();
  expect(screen.queryByLabelText('Internal note')).not.toBeInTheDocument();
  expect(screen.queryByText('Take this ticket')).not.toBeInTheDocument();
  expect(screen.queryByText('buyer@example.test')).not.toBeInTheDocument();
  expect(screen.getByText(/Closed by support · حل شد/)).toBeInTheDocument();
});
it('gives staff notes, status, assignment and the requester address', async () => {
  as('admin', agent);
  serve(staffTicket, [message]);
  mount(<TicketDetail id={tid} />);
  expect(await screen.findByText('buyer@example.test')).toBeInTheDocument();
  expect(screen.getByLabelText('Internal note')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Take this ticket' })).toBeEnabled();
  expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0);
  await waitFor(() => {
    expect(screen.getByRole('option', { name: /Agent · agent@example.test/ })).toBeInTheDocument();
  });
});
it('retries a failed reply with the same client_message_id and sends notes as internal', async () => {
  as('support_agent', agent);
  serve(staffTicket, [message]);
  const sent: Record<string, unknown>[] = [];
  server.use(
    http.post(base + '/tickets/' + tid + '/entries', async ({ request }) => {
      sent.push((await request.json()) as Record<string, unknown>);
      return sent.length === 1
        ? HttpResponse.error()
        : HttpResponse.json(
            {
              data: {
                ...message,
                id: '01900000-0000-7000-8000-0000000000b3',
                seq: 2,
                kind: 'note',
              },
              meta: { ticket: { ...staffTicket, status: 'open' } },
            },
            { status: 201 },
          );
    }),
  );
  mount(<TicketDetail id={tid} />);
  const box = await screen.findByLabelText('Your reply');
  await userEvent.type(box, 'checking');
  await userEvent.click(screen.getByRole('button', { name: 'Send reply' }));
  const retry = await screen.findAllByRole('button', { name: 'Retry' });
  const button = retry.at(-1);
  if (!button) throw Error('Missing retry');
  await userEvent.click(button);
  await waitFor(() => {
    expect(sent).toHaveLength(2);
  });
  expect(sent[1]?.client_message_id).toBe(sent[0]?.client_message_id);
  await waitFor(() => {
    expect(screen.getByLabelText('Your reply')).toHaveValue('');
  });
  await userEvent.click(screen.getByLabelText('Internal note'));
  await userEvent.type(screen.getByLabelText('Internal note', { selector: 'textarea' }), 'private');
  await userEvent.click(screen.getByRole('button', { name: 'Add note' }));
  await waitFor(() => {
    expect(sent).toHaveLength(3);
  });
  expect(sent[2]).toMatchObject({ body: 'private', internal: true });
  expect(sent[2]).not.toHaveProperty('status');
  expect(sent[2]?.client_message_id).not.toBe(sent[0]?.client_message_id);
});
it('hides the composer on a closed ticket', async () => {
  as('customer');
  serve(
    {
      ...customerTicket,
      status: 'closed',
      awaiting: null,
      can: { ...can, reply: false, close: false },
    },
    [message],
  );
  mount(<TicketDetail id={tid} />);
  expect(await screen.findByText('This ticket is closed.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
});
it('closes with an optional reason', async () => {
  as('customer');
  serve(customerTicket, [message]);
  let body: unknown;
  server.use(
    http.post(base + '/tickets/' + tid + '/close', async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({
        data: {
          ...customerTicket,
          status: 'closed',
          awaiting: null,
          can: { ...can, reply: false, close: false },
        },
      });
    }),
  );
  mount(<TicketDetail id={tid} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Close ticket' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.type(within(dialog).getByLabelText('Reason (optional)'), 'solved');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Close ticket' }));
  await waitFor(() => {
    expect(body).toEqual({ reason: 'solved' });
  });
});
it('shows the desk counters and flags for staff scopes', async () => {
  as('support_agent', agent);
  const counts = { open: 4, pending: 1, resolved: 0, closed: 9 };
  server.use(
    http.get(base + '/tickets/summary', () =>
      HttpResponse.json({
        data: {
          mine: { open: 0, pending: 0, resolved: 0, closed: 0 },
          desk: { ...counts, queue: 3, assigned_to_me: 2, overdue: 1 },
        },
      }),
    ),
    http.get(base + '/tickets', ({ request }) => {
      expect(new URL(request.url).searchParams.get('scope')).toBe('queue');
      return HttpResponse.json({
        data: [staffTicket],
        meta: { per_page: 20, next_cursor: null },
      });
    }),
  );
  mount(<Board scopes={['queue', 'assigned', 'all']} initial="queue" />);
  expect(await screen.findByText('#7')).toBeInTheDocument();
  expect(screen.getByText(/buyer@example.test/)).toBeInTheDocument();
  expect(screen.getAllByText('Unassigned').length).toBeGreaterThan(0);
  expect(await screen.findByText('3', { selector: '.tk-stat b' })).toBeInTheDocument();
});
