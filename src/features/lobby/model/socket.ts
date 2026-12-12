import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { useEffect, useRef } from 'react';
import { z } from 'zod';

import { refresh, useSession } from '@/features/auth';
import { env } from '@/shared/config/env';

import { reconnectDelay } from './lobby';
import { useLobbyStats } from './telemetry';

/** One Echo connection to `private-lobby` with the same reconnect rules as the support chat, reporting to the telemetry store. */
export function useLobbySocket(notify: (event: 'sync' | 'message', payload?: unknown) => void) {
  const grant = useSession((s) => s.grant);
  const call = useRef(notify);
  useEffect(() => {
    call.current = notify;
  }, [notify]);
  useEffect(() => {
    const stats = () => useLobbyStats.getState();
    if (!grant || !env.VITE_REVERB_APP_KEY) {
      stats().setPhase('off');
      return;
    }
    let disposed = false,
      attempt = 0;
    let retry: ReturnType<typeof setTimeout>, stable: ReturnType<typeof setTimeout>;
    let current: Echo<'reverb'> | undefined;
    function connect() {
      if (disposed || !grant) return;
      stats().setPhase(attempt === 0 ? 'connecting' : 'reconnecting');
      const echo = new Echo({
        broadcaster: 'reverb',
        Pusher,
        key: env.VITE_REVERB_APP_KEY,
        wsHost: env.VITE_REVERB_HOST,
        wsPort: env.VITE_REVERB_PORT,
        wssPort: env.VITE_REVERB_PORT,
        forceTLS: env.VITE_REVERB_SCHEME === 'https',
        enabledTransports: ['ws', 'wss'],
        authEndpoint: env.VITE_API_ORIGIN + '/api/broadcasting/auth',
        auth: {
          headers: {
            Authorization: 'Bearer ' + grant.token,
            Accept: 'application/json',
            'X-Request-Id': crypto.randomUUID(),
          },
        },
      });
      current = echo;
      const conn = echo.connector.pusher.connection;
      const restore = (code: number) => {
        if (disposed || echo !== current) return;
        current = undefined;
        clearTimeout(stable);
        echo.disconnect();
        const delay = reconnectDelay(code, attempt++);
        if (delay === null) {
          stats().setPhase('blocked');
          return;
        }
        stats().setPhase('reconnecting');
        retry = setTimeout(() => {
          if (grant.expiresAt < Date.now() + 60000)
            void refresh()
              .then(() => {
                if (!disposed && useSession.getState().grant === grant) connect();
              })
              .catch(() => {
                if (!disposed && useSession.getState().grant === grant) connect();
              });
          else connect();
        }, delay);
      };
      conn.bind('connected', () => {
        if (disposed) return;
        stats().setPhase('live');
        stable = setTimeout(() => {
          attempt = 0;
        }, 60000);
        call.current('sync');
      });
      conn.bind('unavailable', () => {
        restore(4100);
      });
      conn.bind('disconnected', () => {
        restore(4100);
      });
      conn.bind('error', (e: unknown) => {
        const code = z
          .object({ error: z.object({ data: z.object({ code: z.number() }) }) })
          .safeParse(e);
        if (code.success) restore(code.data.error.data.code);
      });
      const channel = echo.private('lobby');
      channel.subscribed(() => {
        call.current('sync');
      });
      channel.listen('.lobby.message', (v: unknown) => {
        stats().note();
        call.current('message', v);
      });
      channel.error((e: unknown) => {
        const status = z.object({ status: z.number() }).safeParse(e).data?.status;
        if (status === 403) {
          echo.leave('lobby');
          stats().setPhase('blocked');
        } else if (status === 401)
          void refresh().catch(() => {
            restore(4100);
          });
        else restore(4100);
      });
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      clearTimeout(stable);
      current?.disconnect();
      stats().setPhase('off');
    };
  }, [grant]);
}
