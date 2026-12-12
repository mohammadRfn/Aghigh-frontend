import { z } from 'zod';

import { role } from '@/features/auth';
import { api, data, search } from '@/shared/api/http';

export const lobbyMessage = z.object({
  seq: z.int().positive(),
  handle: z.string().min(1),
  role,
  body: z.string(),
  client_message_id: z.string(),
  created_at: z.iso.datetime(),
  server_time: z.iso.datetime().optional(),
});
export type LobbyMessage = z.infer<typeof lobbyMessage>;

const reading = z.number().nullable();
export const liveStatus = z.object({
  collected_at: z.iso.datetime(),
  cpu: z.object({ load1: reading, cores: reading, pct: reading }),
  memory: z.object({ used_mb: z.number(), limit_mb: z.number(), pct: z.number() }).nullable(),
  latency: z.object({ redis_ms: reading, database_ms: reading }),
  http: z
    .object({ rps: reading, error_rate: reading, p95_ms: reading, window_seconds: reading })
    .nullable(),
  queue: z
    .object({
      backlog: reading,
      pending: reading,
      by_queue: z.record(z.string(), reading),
      oldest_age_seconds: reading,
      estimated_wait_seconds: reading,
      failed: reading,
    })
    .nullable(),
  websocket: z.object({ up: z.boolean(), connections: reading }).nullable(),
});
export type LiveStatus = z.infer<typeof liveStatus>;

export const lobbyApi = {
  list: (params: { after_seq?: number; limit?: number }, signal?: AbortSignal) =>
    api(
      '/lobby/messages' + search(params),
      z.object({
        data: z.array(lobbyMessage),
        meta: z.object({
          limit: z.int(),
          has_more: z.boolean(),
          last_seq: z.int(),
          you: z.object({ handle: z.string(), role }),
        }),
      }),
      { auth: true, ...(signal ? { signal } : {}) },
    ),
  send: (body: string, client_message_id: string) =>
    api('/lobby/messages', data(lobbyMessage), {
      auth: true,
      method: 'POST',
      body: { body, client_message_id },
    }),
  status: (signal?: AbortSignal) => api('/status/live', data(liveStatus), signal ? { signal } : {}),
};
