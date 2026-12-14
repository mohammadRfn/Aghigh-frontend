import { z } from 'zod';

import { role } from '@/features/auth';
import { api, data, page, search } from '@/shared/api/http';
export const statuses = z.enum(['open', 'pending', 'resolved', 'closed']);
export const priorities = z.enum(['low', 'normal', 'high', 'urgent']);
export const categories = z.enum(['order', 'payment', 'account', 'product', 'technical', 'other']);
export type Status = z.infer<typeof statuses>;
export type Priority = z.infer<typeof priorities>;
export type Category = z.infer<typeof categories>;
export const scopes = ['mine', 'assigned', 'queue', 'all'] as const;
export type Scope = (typeof scopes)[number];
const can = z.object({
  reply: z.boolean(),
  note: z.boolean(),
  set_status: z.boolean(),
  set_priority: z.boolean(),
  assign: z.boolean(),
  assign_others: z.boolean(),
  close: z.boolean(),
  reopen: z.boolean(),
  rate: z.boolean(),
});
export type Can = z.infer<typeof can>;
/** One shape for both views: the staff fields are absent for requesters, `can` only on single-ticket reads. */
export const ticket = z.object({
  id: z.uuid(),
  number: z.int().positive(),
  subject: z.string(),
  category: categories,
  priority: priorities,
  status: statuses,
  awaiting: z.enum(['staff', 'requester']).nullable(),
  last_seq: z.int(),
  rating: z.int().min(1).max(5).nullable(),
  rating_comment: z.string().nullable(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  last_activity_at: z.iso.datetime(),
  resolved_at: z.iso.datetime().nullable(),
  closed_at: z.iso.datetime().nullable(),
  closed_by: z.string().nullable(),
  requester_id: z.uuid().optional(),
  requester_role: role.optional(),
  requester_email: z.string().nullable().optional(),
  assigned_agent_id: z.uuid().nullable().optional(),
  assigned_agent_email: z.string().nullable().optional(),
  first_response_due_at: z.iso.datetime().nullable().optional(),
  first_responded_at: z.iso.datetime().nullable().optional(),
  overdue: z.boolean().optional(),
  can: can.optional(),
});
export type Ticket = z.infer<typeof ticket>;
export const entry = z.object({
  id: z.uuid(),
  ticket_id: z.uuid(),
  seq: z.int().positive(),
  kind: z.enum(['message', 'note', 'event']),
  author_role: z.string(),
  from_requester: z.boolean(),
  body: z.string().nullable(),
  event: z.string().nullable(),
  meta: z.record(z.string(), z.unknown()).nullable(),
  client_message_id: z.string().nullable(),
  created_at: z.iso.datetime(),
  internal: z.boolean().optional(),
  author_id: z.uuid().nullable().optional(),
});
export type Entry = z.infer<typeof entry>;
const counts = z.object({
  open: z.int(),
  pending: z.int(),
  resolved: z.int(),
  closed: z.int(),
});
export const summary = z.object({
  mine: counts,
  desk: counts.extend({ queue: z.int(), assigned_to_me: z.int(), overdue: z.int() }).nullable(),
});
export type Summary = z.infer<typeof summary>;
export const staffMember = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  role,
});
export type StaffMember = z.infer<typeof staffMember>;
export interface ListParams {
  scope: Scope;
  status?: string;
  priority?: string;
  category?: string;
  q?: string;
  overdue?: boolean;
  cursor?: string | null;
}
export interface NewTicket {
  subject: string;
  body: string;
  category: Category;
  priority: Priority;
  client_request_id: string;
}
const base = (id: string) => '/tickets/' + encodeURIComponent(id);
const entries = z.object({
  data: z.array(entry),
  meta: z.object({ limit: z.int(), has_more: z.boolean(), last_seq: z.int() }),
});
const one = data(ticket);
export const tickets = {
  list: (p: ListParams, signal?: AbortSignal) =>
    api(
      '/tickets' +
        search({
          scope: p.scope,
          status: p.status,
          priority: p.priority,
          category: p.category,
          q: p.q,
          overdue: p.overdue ? '1' : undefined,
          cursor: p.cursor,
        }),
      page(ticket),
      { auth: true, signal },
    ),
  summary: (signal?: AbortSignal) => api('/tickets/summary', data(summary), { auth: true, signal }),
  staff: () => api('/tickets/staff-members', data(z.array(staffMember)), { auth: true }),
  open: (body: NewTicket) => api('/tickets', one, { method: 'POST', auth: true, body }),
  get: (id: string, signal?: AbortSignal) => api(base(id), one, { auth: true, signal }),
  /** The whole timeline: pages forward with after_seq until has_more is false (threads are short). */
  timeline: async (id: string, signal?: AbortSignal) => {
    const all: Entry[] = [];
    let after = 0;
    for (let guard = 0; guard < 50; guard++) {
      const r = await api(
        base(id) + '/entries' + search({ after_seq: after, limit: 200 }),
        entries,
        {
          auth: true,
          signal,
        },
      );
      all.push(...r.data);
      if (!r.meta.has_more) break;
      after = r.meta.last_seq;
    }
    return all;
  },
  reply: (
    id: string,
    body: { body: string; client_message_id: string; internal?: boolean; status?: string },
  ) =>
    api(base(id) + '/entries', z.object({ data: entry, meta: z.object({ ticket }) }), {
      method: 'POST',
      auth: true,
      body,
    }),
  update: (id: string, body: { priority?: Priority; category?: Category; status?: Status }) =>
    api(base(id), one, { method: 'PATCH', auth: true, body }),
  assign: (id: string, agent_id: string | null) =>
    api(base(id) + '/assign', one, { method: 'POST', auth: true, body: { agent_id } }),
  close: (id: string, reason?: string) =>
    api(base(id) + '/close', one, { method: 'POST', auth: true, body: reason ? { reason } : {} }),
  reopen: (id: string) => api(base(id) + '/reopen', one, { method: 'POST', auth: true }),
  rate: (id: string, rating: number, comment?: string) =>
    api(base(id) + '/rating', one, {
      method: 'POST',
      auth: true,
      body: comment ? { rating, comment } : { rating },
    }),
};
export const newKey = () => 'tk_' + crypto.randomUUID().replaceAll('-', '');
