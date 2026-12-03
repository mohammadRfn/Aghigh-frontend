import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { z } from 'zod';

import { useSession } from '@/features/auth';
import { ApiError } from '@/shared/api/http';
import { useText } from '@/shared/i18n';
import { Empty, ErrorBox, Loading, Modal, useLimit } from '@/shared/ui/feedback';
import { toast } from '@/shared/ui/Toast';

import { chat, type Conversation, type Message } from '../api/chat';
import { useSocket } from '../model/socket';
import { fill, mergeMessages } from '../reconnect';
import { Transcript } from './Transcript';
type Draft = { key: string; body: string; state: 'sending' | 'failed' | 'rejected' };
function Thread({
  c,
  sync,
  connected,
  typing,
}: {
  c: Conversation;
  sync: number;
  connected: boolean;
  typing: boolean;
}) {
  const t = useText(),
    user = useSession((s) => s.user),
    wait = useLimit();
  const [messages, set] = useState<Message[]>([]),
    [outbox, setOut] = useState<Draft[]>([]),
    [body, setBody] = useState(''),
    [error, setError] = useState<unknown>(),
    [more, setMore] = useState(false);
  const last = useRef(0),
    lastTyping = useRef(0),
    active = useRef(true),
    guard = useRef(new Set<string>());

  const apply = useCallback((batch: Message[]) => {
    if (!active.current) return;
    set((prev) => mergeMessages(prev, batch));
    setOut((prev) => prev.filter((d) => !batch.some((m) => m.client_message_id === d.key)));
    last.current = Math.max(last.current, ...batch.map((m) => m.seq));
  }, []);
  const initial = useQuery({
    queryKey: ['thread', c.id],
    queryFn: ({ signal }) => chat.history(c.id, {}, signal),
    retry: false,
  });
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    if (initial.data && last.current===0) {
      apply(initial.data.data);
      setMore(initial.data.meta.has_more);
    }
  }, [initial.data, apply]);
  useEffect(() => {
    if (!initial.data) return;
    const controller = new AbortController();
    let busy = false;
    const syncNow = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        await fill(
          last.current,
          (n) => chat.history(c.id, { after_seq: n, limit: 200 }, controller.signal),
          (batch) => {
            if (!controller.signal.aborted) {apply(batch);setError(null)}
          },
        );
      } catch (e) {
        if (!controller.signal.aborted) setError(e);
      } finally {
        busy = false;
      }
    };
    void syncNow();
    const id = connected ? undefined : setInterval(() => void syncNow(), 10000);
    const observe = () => void syncNow();
    document.addEventListener('visibilitychange', observe);
    return () => {
      controller.abort();
      clearInterval(id);
      document.removeEventListener('visibilitychange', observe);
    };
  }, [sync, initial.data, c.id, connected, apply]);
  const newest = messages.at(-1)?.seq;
  useEffect(() => {
    if (newest && !document.hidden) {
      const timer = setTimeout(() => void chat.read(c.id, newest).catch(setError), 400);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [newest, c.id]);
  const send = async (d: Draft) => {
    if (guard.current.has(d.key)) return;
    guard.current.add(d.key);
    setOut((prev) => [...prev.filter((x) => x.key !== d.key), { ...d, state: 'sending' }]);
    try {
      const r = await chat.send(c.id, d.body, d.key);
      if (active.current) {
        set((prev) => mergeMessages(prev, [r.data]));
        setOut((prev) => prev.filter((x) => x.key !== d.key));
      }
    } catch (e) {
      if (active.current) {
        setError(e);
        setOut((prev) =>
          prev.map((x) =>
            x.key === d.key
              ? {
                  ...x,
                  state:
                    e instanceof ApiError && e.slug === 'client-message-id-reuse'
                      ? 'rejected'
                      : 'failed',
                }
              : x,
          ),
        );
      }
    } finally {
      guard.current.delete(d.key);
    }
  };
  const resendFailed = useEffectEvent(() => {
    for (const d of outbox) if (d.state === 'failed') void send(d);
  });
  useEffect(() => {
    if (connected) resendFailed();
  }, [connected]);
  const compose = () => {
    const value = body.trim();
    if (!value || Array.from(value).length > 2000 || wait) return;
    setBody('');
    void send({ key: crypto.randomUUID(), body: value, state: 'sending' });
  };
  return (
    <>
      <ErrorBox error={error || initial.error} retry={initial.refetch} />
      {initial.isPending && <Loading />}
      {more && (
        <button
          onClick={() =>
            void chat
              .history(c.id, { before_seq: messages[0]?.seq ?? 1 })
              .then((r) => {
                apply(r.data);
                setMore(r.meta.has_more);
              })
              .catch(setError)
          }
        >
          {t('Earlier messages')}
        </button>
      )}
      <Transcript messages={messages} me={user?.id} />
      <div aria-live="polite">
        {outbox.map((d) => (
          <article className="mine" key={d.key}>
            <p>{d.body}</p>
            {d.state === 'sending' ? (
              t('Sending')
            ) : d.state === 'failed' ? (
              <button disabled={!!wait} onClick={() => void send(d)}>
                {t('Retry')}
              </button>
            ) : (
              t('Message ID conflict')
            )}
          </article>
        ))}
      </div>
      <div className="rail">
        <button onClick={() => void initial.refetch()}>{t('Refresh')}</button>
      </div>
      {typing && <small role="status">{t('Typing…')}</small>}
      {c.status !== 'closed' && (user?.role === 'customer' || c.assigned_agent_id === user?.id) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            compose();
          }}
        >
          <label>
            {t('Message')}
            <textarea
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (Date.now() - lastTyping.current > 3000) {
                  lastTyping.current = Date.now();
                  void chat.typing(c.id).catch(() => {});
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  compose();
                }
              }}
            />
          </label>
          <small>{Array.from(body).length} / 2000</small>
          <button disabled={!!wait || !body.trim() || Array.from(body.trim()).length > 2000}>
            {t('Send')}
          </button>
        </form>
      )}
    </>
  );
}
export function Console({ agent = false }: { agent?: boolean }) {
  const t = useText();
  const [open, setOpen] = useState(agent),
    [status, setStatus] = useState(''),
    [id, setId] = useState(''),
    [sync, bump] = useState(0),
    [typing, setTyping] = useState(false),
    [action, setAction] = useState<'close' | 'release' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wait = useLimit();
  const me = useSession((s) => s.user?.id);
  const q = useInfiniteQuery({
    queryKey: ['conversations', me, status],
    queryFn: ({ pageParam }) => chat.list(status, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (p) => p.meta.next_cursor,
    refetchInterval: 30000,
  });
  const all = q.data?.pages.flatMap((p) => p.data) ?? [],
    c = all.find((x) => x.id === id) ?? all[0];
  const presence = useQuery({
    queryKey: ['presence', me],
    queryFn: chat.presence,
    refetchInterval: 30000,
  });
  const [help, setHelp] = useState(false),
    [sound, setSound] = useState(false);
  const state = useSocket(open ? c?.id : undefined, agent, (event, v) => {
    if (event === 'typing') {
      const ev = z.object({ user_id: z.uuid(), expires_in: z.number() }).safeParse(v);
      if (ev.success && ev.data.user_id !== me) {
        setTyping(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          setTyping(false);
        }, ev.data.expires_in * 1000);
      }
    } else {
      bump((x) => x + 1);
      if (event !== 'message.sent') void q.refetch();
      if (event === 'queue.updated') {
        toast(t('Queue updated'));
        if (sound) {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          gain.gain.value = 0.035;
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
          osc.onended = () => void ctx.close();
        }
      }
    }
  });
  const m = useMutation({
    mutationFn: async (kind: 'start' | 'claim' | 'close' | 'release') =>
      kind === 'start'
        ? chat.start()
        : kind === 'claim'
          ? chat.claim()
          : c
            ? chat.change(c.id, kind)
            : null,
    onSuccess: async (r, kind) => {
      setAction(null);
      if (r) setId(r.data.id);
      else if (kind === 'claim') toast(t('Queue is empty'));
      setStatus('');
      await q.refetch();
    },
  });

  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (!agent) return;
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyC') {
      e.preventDefault();
      if (!wait && !m.isPending) m.mutate('claim');
      return;
    }
    if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[role=dialog]'))
      return;
    const ix = all.findIndex((x) => x.id === c?.id);
    const next = all[ix + (e.key === 'j' ? 1 : -1)];
    if (next && (e.key === 'j' || e.key === 'k')) setId(next.id);
  });
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      keys(e);
    };
    document.addEventListener('keydown', handle);
    return () => {
      document.removeEventListener('keydown', handle);
    };
  }, []);
  const panel = (
    <>
      <header>
        <h2>{agent ? t('Support desk') : t('Customer support')}</h2>
        <small>
          {state === 'config-error'
            ? t('Configuration error')
            : state === 'connected'
              ? t('Connected')
              : state === 'reconnecting'
                ? t('Reconnecting')
                : t('REST connection')}
        </small>
      </header>
      {presence.data && (
        <small>
          {typeof presence.data.data.agents_online === 'number'
            ? String(presence.data.data.agents_online) + ' ' + t('agents online')
            : presence.data.data.agents_online === true
              ? t('Support is online')
              : presence.data.data.agents_online === false
                ? t('Agents offline')
                : t('Presence unavailable')}
        </small>
      )}
      <ErrorBox error={m.error || q.error} retry={q.refetch} />
      {agent && (
        <div className="rail">
          <button
            onClick={() => {
              setHelp(true);
            }}
          >
            {t('Keyboard shortcuts')}
          </button>
          <button
            aria-pressed={sound}
            onClick={() => {
              setSound(!sound);
            }}
          >
            {t('Queue sound')}
          </button>
          <Modal open={help} onOpen={setHelp} title={t('Keyboard shortcuts')}>
            <p>J / K · {t('Navigate conversations')}</p>
            <p>Ctrl Shift C · {t('Take next')}</p>
            <p>Ctrl Enter · {t('Send')}</p>
          </Modal>
        </div>
      )}
      <div className={agent ? 'desk' : ''}>
        <aside>
          {agent && (
            <>
              <button
                className="primary"
                disabled={m.isPending || !!wait}
                onClick={() => {
                  m.mutate('claim');
                }}
              >
                {t('Take next')}
              </button>
              <select
                aria-label={t('Status')}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                }}
              >
                <option value="">{t('All')}</option>
                <option value="claimed">{t('Assigned')}</option>
                <option value="closed">{t('Closed')}</option>
              </select>
              {all.map((x) => (
                <button
                  key={x.id}
                  onClick={() => {
                    setId(x.id);
                  }}
                >
                  {x.id.slice(-8)} · {x.unread ?? 0}
                </button>
              ))}
              {q.hasNextPage && (
                <button onClick={() => void q.fetchNextPage()}>{t('Load more')}</button>
              )}
            </>
          )}
        </aside>
        <div>
          {q.isPending ? (
            <Loading />
          ) : c ? (
            <Thread
              key={c.id}
              c={c}
              sync={sync}
              connected={state === 'connected'}
              typing={typing}
            />
          ) : (
            <Empty>{t('No conversations')}</Empty>
          )}
        </div>
        <aside>
          {c && (
            <p>
              {c.status === 'waiting'
                ? t('Waiting for an agent')
                : c.status === 'claimed'
                  ? t('Assigned')
                  : t('Closed')}
            </p>
          )}
          {c && c.status !== 'closed' && (
            <button
              onClick={() => {
                setAction('close');
              }}
            >
              {t('Close conversation')}
            </button>
          )}
          {c && agent && c.status === 'claimed' && (
            <button
              onClick={() => {
                setAction('release');
              }}
            >
              {t('Release')}
            </button>
          )}
          {!agent && (!c || c.status === 'closed') && (
            <button
              disabled={m.isPending || !!wait}
              onClick={() => {
                m.mutate('start');
              }}
            >
              {t('Start conversation')}
            </button>
          )}
        </aside>
      </div>
      <Modal
        open={action !== null}
        onOpen={() => {
          setAction(null);
        }}
        title={t('Confirm conversation change')}
      >
        <button
          disabled={m.isPending || !!wait}
          onClick={() => {
            if (action) m.mutate(action);
          }}
        >
          {t('Confirm')}
        </button>
      </Modal>
    </>
  );
  return agent ? (
    <section className="panel">{panel}</section>
  ) : (
    <>
      <button
        className="launcher"
        onClick={() => {
          setOpen(true);
        }}
        aria-label={t('Open support')}
      >
        <MessageCircle />
        {all.reduce((n, x) => n + (x.unread ?? 0), 0) || ''}
      </button>
      <Modal open={open} onOpen={setOpen} title={t('Chat')}>
        {panel}
      </Modal>
    </>
  );
}
