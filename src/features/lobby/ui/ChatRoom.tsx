import { Link } from '@tanstack/react-router';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';

import { type Person, useSession } from '@/features/auth';
import { useText } from '@/shared/i18n';

import { lobbyApi, type LobbyMessage, lobbyMessage } from '../api/lobby';
import { clock, type Entry, fmt, mergeEntries, newKey } from '../model/lobby';
import { useLobbySocket } from '../model/socket';
import { useLobbyStats } from '../model/telemetry';

const MAX_CHARS = 500;

export function ChatRoom() {
  const t = useText();
  const grant = useSession((s) => s.grant);
  const phase = useLobbyStats((s) => s.phase);
  const online = useLobbyStats((s) => s.history.at(-1)?.websocket?.connections ?? null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [you, setYou] = useState<{ handle: string; role: Person['role'] } | null>(null);
  const [text, setText] = useState('');
  const [unseen, setUnseen] = useState(0);
  const lastSeq = useRef(0);
  const sentAt = useRef(new Map<string, number>());
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  /** Merge confirmed messages. `viaSocket` broadcasts also measure the send -> broadcast round trip. */
  const apply = useCallback((batch: LobbyMessage[], viaSocket: boolean) => {
    if (batch.length === 0) return;
    for (const m of batch) {
      lastSeq.current = Math.max(lastSeq.current, m.seq);
      const started = sentAt.current.get(m.client_message_id);
      if (viaSocket && started !== undefined) {
        useLobbyStats.getState().delivered(Math.round(performance.now() - started));
        sentAt.current.delete(m.client_message_id);
      }
    }
    setEntries((cur) => mergeEntries(cur, batch));
    if (!stick.current) setUnseen((n) => n + batch.length);
  }, []);

  const sync = useCallback(async () => {
    if (!useSession.getState().grant) return;
    try {
      let after = lastSeq.current;
      for (let pages = 0; pages < 20; pages++) {
        const page = await lobbyApi.list(
          after === 0 ? { limit: 50 } : { after_seq: after, limit: 100 },
        );
        setYou(page.meta.you);
        apply(page.data, false);
        if (after === 0 || !page.meta.has_more) return;
        const next = page.data.at(-1)?.seq;
        if (next === undefined || next <= after) return;
        after = next;
      }
    } catch {
      // the connection pill shows the problem; the polling fallback retries
    }
  }, [apply]);

  useLobbySocket(
    useCallback(
      (event, payload) => {
        if (event === 'sync') {
          void sync();
          return;
        }
        const parsed = lobbyMessage.safeParse(payload);
        if (!parsed.success) {
          void sync();
          return;
        }
        if (parsed.data.seq > lastSeq.current + 1 && lastSeq.current > 0) void sync();
        apply([parsed.data], true);
      },
      [apply, sync],
    ),
  );

  // First load, and the REST fallback while the live connection is not up (REST is the truth, ADR 0009).
  useEffect(() => {
    if (!grant) return;
    void sync();
    const id = setInterval(() => {
      if (useLobbyStats.getState().phase !== 'live') void sync();
    }, 10000);
    return () => {
      clearInterval(id);
    };
  }, [grant, sync]);

  useEffect(() => {
    const el = log.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [entries]);

  const send = useCallback(
    async (body: string, key = newKey()) => {
      const mine = useSession.getState().user;
      const draft: Entry = {
        seq: 0,
        handle: '',
        role: mine?.role ?? 'customer',
        body,
        client_message_id: key,
        created_at: new Date().toISOString(),
        state: 'sending',
      };
      stick.current = true;
      sentAt.current.set(key, performance.now());
      setEntries((cur) => [...cur.filter((e) => e.client_message_id !== key), draft]);
      try {
        apply([(await lobbyApi.send(body, key)).data], false);
      } catch {
        sentAt.current.delete(key);
        setEntries((cur) =>
          cur.map((e) => (e.client_message_id === key ? { ...e, state: 'failed' } : e)),
        );
      }
    },
    [apply],
  );

  const size = Array.from(text).length;
  const over = size > MAX_CHARS;
  const submit = () => {
    const body = text.trim();
    if (!body || over) return;
    setText('');
    void send(body);
  };
  const label = {
    live: t('Live'),
    connecting: t('Connecting…'),
    reconnecting: t('Connecting…'),
    blocked: t('Live connection unavailable'),
    off: t('Polling every 10 seconds'),
  }[phase];

  return (
    <section className="room" aria-label={t('Lobby chat')}>
      <header className="room-head">
        <div>
          <h2>{t('Lobby chat')}</h2>
          <small>{t('Everyone signed in can chat here. Messages are public and temporary.')}</small>
        </div>
        <span
          className={'pill ' + (phase === 'live' ? 'live' : phase === 'blocked' ? 'down' : 'wait')}
        >
          {label}
        </span>
      </header>
      {grant ? (
        <>
          <div className="log-wrap">
            <div
              className="log"
              role="log"
              ref={log}
              onScroll={(e) => {
                const el = e.currentTarget;
                stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
                if (stick.current) setUnseen(0);
              }}
            >
              {entries.length === 0 && <p className="note">{t('No messages yet. Say hello!')}</p>}
              {entries.map((e) => {
                const mine = e.state !== undefined || (you !== null && e.handle === you.handle);
                const handle = e.handle || you?.handle || '';
                const hue = (Number.parseInt(handle || '0', 16) * 37) % 360;
                return (
                  <article
                    key={e.state ? 'p' + e.client_message_id : e.seq}
                    className={'bubble' + (mine ? ' mine' : '')}
                    data-state={e.state}
                  >
                    <header>
                      <b
                        className="who"
                        style={{ '--h': hue } as CSSProperties}
                        title={t('Anonymous handle')}
                      >
                        #{handle}
                      </b>
                      {e.role !== 'customer' && (
                        <span className="role-tag">
                          {e.role === 'admin' ? t('Administrator') : t('Support agent')}
                        </span>
                      )}
                      <time dateTime={e.created_at}>{clock(e.created_at)}</time>
                    </header>
                    <p>{e.body}</p>
                    {e.state === 'sending' && <small className="note">{t('Sending…')}</small>}
                    {e.state === 'failed' && (
                      <small className="failed">
                        {t('Not sent')}{' '}
                        <button
                          className="sm"
                          onClick={() => {
                            void send(e.body, e.client_message_id);
                          }}
                        >
                          {t('Retry')}
                        </button>
                      </small>
                    )}
                  </article>
                );
              })}
            </div>
            {unseen > 0 && (
              <button
                className="newer sm"
                onClick={() => {
                  const el = log.current;
                  if (el) el.scrollTop = el.scrollHeight;
                  stick.current = true;
                  setUnseen(0);
                }}
              >
                {t('New messages')} · {fmt(unseen)} ↓
              </button>
            )}
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <textarea
              aria-label={t('Write a message')}
              placeholder={t('Write a message')}
              value={text}
              rows={1}
              onChange={(e) => {
                setText(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
            <div className="composer-side">
              <small className={'counter' + (over ? ' over' : '')}>
                {fmt(size)}/{fmt(MAX_CHARS)}
              </small>
              <button className="primary" type="submit" disabled={!text.trim() || over}>
                {t('Send')}
              </button>
            </div>
          </form>
          {online !== null && (
            <small className="note online">
              {t('Server connections')}: {fmt(online)}
            </small>
          )}
        </>
      ) : (
        <div className="locked">
          <p>{t('Sign in to join the chat')}</p>
          <Link className="primary" to="/login" search={{ redirect: '/lobby' }}>
            {t('Sign in')}
          </Link>
        </div>
      )}
    </section>
  );
}
