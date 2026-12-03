import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { refresh, useSession } from '@/features/auth';
import { env } from '@/shared/config/env';

import { chat } from '../api/chat';
import { reconnectDelay } from '../reconnect';
export function useSocket(
  id: string | undefined,
  agent: boolean,
  notify: (event: string, payload?: unknown) => void,
) {
  const grant = useSession((s) => s.grant);
  const call = useRef(notify);
  useEffect(() => {
    call.current = notify;
  }, [notify]);
  const [state, set] = useState('offline');
  useEffect(() => {
    if (!grant || !env.VITE_REVERB_APP_KEY) return;
    let disposed = false,
      attempt = 0;
    let retry: ReturnType<typeof setTimeout>,
      stable: ReturnType<typeof setTimeout>,
      beat: ReturnType<typeof setInterval>;
    let current: Echo<'reverb'> | undefined;
    function connect() {
      if (disposed || !grant) return;
      set('reconnecting');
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
        clearInterval(beat);
        clearTimeout(stable);
        echo.disconnect();
        const delay = reconnectDelay(code, attempt++);
        if (delay === null) {
          set('config-error');
          return;
        }
        set('reconnecting');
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
        set('connected');
        stable = setTimeout(() => {
          attempt = 0;
        }, 60000);
        const pulse = () => void chat.heartbeat(echo.socketId()).catch(() => {});
        pulse();
        beat = setInterval(pulse, 30000);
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
      for (const name of [
        ...(id ? ['conversation.' + id] : []),
        ...(agent ? ['agents.queue'] : []),
      ]) {
        const c = echo.private(name);
        c.subscribed(() => {
          call.current('sync');
        });
        for (const event of ['message.sent', 'conversation.updated', 'typing', 'queue.updated'])
          c.listen('.' + event, (v: unknown) => {
            call.current(event, v);
          });
        c.error((e: unknown) => {
          const status = z.object({ status: z.number() }).safeParse(e).data?.status;
          if (status === 403) {
            echo.leave(name);
            call.current('forbidden');
          } else if (status === 401)
            void refresh().catch(() => {
              restore(4100);
            });
          else restore(4100);
        });
      }
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      clearTimeout(stable);
      clearInterval(beat);
      current?.disconnect();
    };
  }, [grant, id, agent]);
  return state;
}
