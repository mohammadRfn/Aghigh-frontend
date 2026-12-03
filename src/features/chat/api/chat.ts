import { z } from 'zod';

import { role } from '@/features/auth';
import { api, data, page, search } from '@/shared/api/http';
export const conversation = z.object({
  id: z.uuid(),
  status: z.enum(['waiting', 'claimed', 'closed']),
  customer_id: z.uuid(),
  assigned_agent_id: z.uuid().nullable(),
  last_seq: z.int(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  closed_at: z.iso.datetime().nullable(),
  unread: z.int().optional(),
});
export const message = z.object({
  id: z.uuid(),
  conversation_id: z.uuid(),
  seq: z.int().positive(),
  sender_id: z.uuid(),
  sender_role: role,
  body: z.string(),
  client_message_id: z.string(),
  created_at: z.iso.datetime(),
  server_time: z.iso.datetime().optional(),
});
export type Conversation = z.infer<typeof conversation>;
export type Message = z.infer<typeof message>;
const presence = z.object({
  agents_online: z.union([z.boolean(), z.int(), z.null()]),
  online_user_ids: z.array(z.uuid()).optional(),
});
const base = (id: string) => '/conversations/' + encodeURIComponent(id);
export const chat = {
  list: (status: string, cursor: string | null) =>
    api('/conversations' + search({ status, cursor }), page(conversation), { auth: true }),
  start: () => api('/conversations', data(conversation), { method: 'POST', auth: true }),
  claim: () =>
    api('/support/queue/claim', data(conversation).nullable(), { method: 'POST', auth: true }),
  change: (id: string, action: 'close' | 'release') =>
    api(base(id) + '/' + action, data(conversation), { method: 'POST', auth: true }),
  history: (
    id: string,
    params: { after_seq?: number; before_seq?: number; limit?: number },
    signal?: AbortSignal,
  ) =>
    api(
      base(id) + '/messages' + search(params),
      z.object({
        data: z.array(message),
        meta: z.object({ has_more: z.boolean(), last_seq: z.int() }),
      }),
      { auth: true, signal },
    ),
  send: (id: string, body: string, client_message_id: string) =>
    api(base(id) + '/messages', data(message), {
      auth: true,
      method: 'POST',
      body: { body, client_message_id },
    }),
  read: (id: string, last_read_seq: number) =>
    api(base(id) + '/read', data(z.object({ last_read_seq: z.int() })), {
      auth: true,
      method: 'POST',
      body: { last_read_seq },
    }),
  typing: (id: string) =>
    api(base(id) + '/typing', data(z.object({ broadcast: z.boolean() })), {
      auth: true,
      method: 'POST',
    }),
  presence: () => api('/presence', data(presence), { auth: true }),
  heartbeat: (socket_id?: string) =>
    api('/presence/heartbeat', data(presence), { auth: true, method: 'POST', body: { socket_id } }),
};
