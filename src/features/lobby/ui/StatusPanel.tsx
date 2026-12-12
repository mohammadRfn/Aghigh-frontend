import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useText } from '@/shared/i18n';

import { type LiveStatus, lobbyApi } from '../api/lobby';
import { fmt, type Level, pressure, sparkPath, toneOf } from '../model/lobby';
import { type Phase, useLobbyStats } from '../model/telemetry';

const SEGMENTS: [Level, number, number][] = [
  ['calm', 0, 30],
  ['busy', 30, 60],
  ['strained', 60, 85],
  ['overloaded', 85, 100],
];
const QUEUES = ['orders', 'broadcasts', 'notifications', 'default'];

function point(percent: number, radius = 80): [number, number] {
  const angle = (Math.PI * percent) / 100;
  return [100 - radius * Math.cos(angle), 100 - radius * Math.sin(angle)];
}
function arc(from: number, to: number) {
  const [x1, y1] = point(from);
  const [x2, y2] = point(to);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} A80 80 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function Gauge({
  score,
  level,
  label,
}: {
  score: number | null;
  level: Level | null;
  label: string;
}) {
  return (
    <svg
      className="gauge"
      viewBox="0 0 200 116"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      {...(score === null ? {} : { 'aria-valuenow': score })}
    >
      {SEGMENTS.map(([name, from, to]) => (
        <path
          key={name}
          d={arc(from, to)}
          className={'seg ' + name + (name === level ? ' on' : '')}
        />
      ))}
      <g
        className="needle"
        style={{
          transform: `rotate(${String(((score ?? 0) / 100) * 180 - 90)}deg)`,
          transformOrigin: '100px 100px',
        }}
      >
        <line x1="100" y1="100" x2="100" y2="32" />
        <circle cx="100" cy="100" r="6" />
      </g>
    </svg>
  );
}

function Spark({ values, ceiling }: { values: (number | null)[]; ceiling?: number }) {
  return (
    <svg className="spark" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true">
      <path d={sparkPath(values, 120, 32, ceiling)} />
    </svg>
  );
}

function Tile(props: {
  label: string;
  value: number | null | undefined;
  unit: string;
  digits?: number;
  detail?: string;
  series?: (number | null)[];
  ceiling?: number;
  bar?: number | null;
}) {
  const bar = props.bar ?? null;
  return (
    <div className="tile-card">
      <small>{props.label}</small>
      <strong>
        {fmt(props.value, props.digits ?? 0)}
        {props.value !== null && props.value !== undefined && (
          <span className="unit" dir="ltr">
            {props.unit}
          </span>
        )}
      </strong>
      {props.detail && <small dir="ltr">{props.detail}</small>}
      {bar !== null && (
        <div className="bar" aria-hidden="true">
          <i
            className={toneOf(bar)}
            style={{ width: String(Math.max(2, Math.min(100, bar))) + '%' }}
          />
        </div>
      )}
      {props.series && (
        <Spark values={props.series} {...(props.ceiling ? { ceiling: props.ceiling } : {})} />
      )}
    </div>
  );
}

function useNow(every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, every);
    return () => {
      clearInterval(id);
    };
  }, [every]);
  return now;
}

export function StatusPanel() {
  const t = useText();
  const query = useQuery({
    queryKey: ['live-status'],
    queryFn: async ({ signal }) => {
      const status = (await lobbyApi.status(signal)).data;
      useLobbyStats.getState().pushStatus(status);
      return status;
    },
    refetchInterval: 2000,
    retry: false,
    gcTime: 0,
  });
  const history = useLobbyStats((s) => s.history);
  const phase = useLobbyStats((s) => s.phase);
  const reconnects = useLobbyStats((s) => s.reconnects);
  const received = useLobbyStats((s) => s.received);
  const deliveries = useLobbyStats((s) => s.deliveries);
  const now = useNow();
  const last = history.at(-1);
  const age = query.dataUpdatedAt
    ? Math.max(0, Math.round((now - query.dataUpdatedAt) / 1000))
    : null;
  const stale = query.isError || (age !== null && age > 8);
  const p = last ? pressure(last) : null;
  const series = (pick: (s: LiveStatus) => number | null | undefined) =>
    history.map((s) => pick(s) ?? null);
  const perMinute = received.filter((time) => time > now - 60000).length;
  const lastDelivery = deliveries.at(-1);
  const averageDelivery = deliveries.length
    ? Math.round(deliveries.reduce((a, b) => a + b, 0) / deliveries.length)
    : null;
  const levelName = p
    ? { calm: t('Calm'), busy: t('Busy'), strained: t('Strained'), overloaded: t('Overloaded') }[
        p.level
      ]
    : '—';
  const driverName = p
    ? {
        cpu: t('CPU load'),
        memory: t('Memory'),
        latency: t('Response time (p95)'),
        errors: t('Error rate'),
        queue: t('Queues'),
        database: t('Database'),
        redis: t('Redis'),
      }[p.driver]
    : '';
  const phaseName: Record<Phase, string> = {
    live: t('Live'),
    connecting: t('Connecting…'),
    reconnecting: t('Connecting…'),
    blocked: t('Live connection unavailable'),
    off: t('Polling every 10 seconds'),
  };
  const queue = last?.queue ?? null;
  const queueNames = queue
    ? [
        ...QUEUES.filter((n) => n in queue.by_queue),
        ...Object.keys(queue.by_queue).filter((n) => !QUEUES.includes(n)),
      ]
    : [];
  const queueMax = Math.max(5, ...queueNames.map((n) => queue?.by_queue[n] ?? 0));
  const ws = last?.websocket ?? null;

  return (
    <section
      className="vitals"
      data-stale={stale || undefined}
      aria-label={t('Live server status')}
    >
      <header className="vitals-head">
        <h2>{t('Live server status')}</h2>
        <span className={'pill ' + (stale ? 'down' : 'live')}>
          {stale ? t('Status unavailable') : `${t('Updated')} ${fmt(age ?? 0)} ${t('seconds ago')}`}
        </span>
      </header>

      <div className="gauge-card">
        <Gauge score={p?.score ?? null} level={p?.level ?? null} label={t('Server pressure')} />
        <div className="gauge-readout">{p ? fmt(p.score) : '—'}</div>
        <div className={'gauge-level ' + (p?.level ?? '')}>
          {t('Server pressure')}: {levelName}
        </div>
        {p && p.level !== 'calm' && (
          <small className="note">
            {t('Mostly driven by')}: {driverName}
          </small>
        )}
      </div>

      {last ? (
        <>
          <div className="tiles">
            <Tile
              label={t('CPU load')}
              value={last.cpu.pct}
              unit="%"
              digits={1}
              bar={last.cpu.pct}
              series={series((s) => s.cpu.pct)}
              ceiling={100}
            />
            <Tile
              label={t('Memory')}
              value={last.memory?.pct}
              unit="%"
              digits={1}
              bar={last.memory?.pct ?? null}
              detail={
                last.memory ? `${fmt(last.memory.used_mb)} / ${fmt(last.memory.limit_mb)} MB` : ''
              }
            />
            <Tile
              label={t('Requests per second')}
              value={last.http?.rps}
              unit="req/s"
              digits={1}
              series={series((s) => s.http?.rps)}
            />
            <Tile
              label={t('Response time (p95)')}
              value={last.http?.p95_ms}
              unit="ms"
              series={series((s) => s.http?.p95_ms)}
            />
            <Tile
              label={t('Error rate')}
              value={last.http?.error_rate == null ? null : last.http.error_rate * 100}
              unit="%"
              digits={1}
              bar={last.http?.error_rate == null ? null : last.http.error_rate * 1000}
            />
            <Tile
              label={t('Database')}
              value={last.latency.database_ms}
              unit="ms"
              digits={1}
              series={series((s) => s.latency.database_ms)}
            />
            <Tile
              label={t('Redis')}
              value={last.latency.redis_ms}
              unit="ms"
              digits={1}
              series={series((s) => s.latency.redis_ms)}
            />
            <Tile
              label={t('Server connections')}
              value={last.websocket?.connections}
              unit=""
              series={series((s) => s.websocket?.connections)}
            />
          </div>

          <div className="tile-card wide">
            <small>{t('Queues')}</small>
            {queue ? (
              <>
                {queueNames.map((name) => (
                  <div className="qrow" key={name}>
                    <span>{name}</span>
                    <div className="bar" aria-hidden="true">
                      <i
                        className="good"
                        style={{
                          width:
                            String(Math.max(2, ((queue.by_queue[name] ?? 0) / queueMax) * 100)) +
                            '%',
                        }}
                      />
                    </div>
                    <b>{fmt(queue.by_queue[name])}</b>
                  </div>
                ))}
                <div className="kv">
                  <div>
                    <small>{t('Oldest waiting job')}</small>
                    <b>
                      {fmt(queue.oldest_age_seconds)}
                      <span className="unit" dir="ltr">
                        s
                      </span>
                    </b>
                  </div>
                  <div>
                    <small>{t('Failed jobs')}</small>
                    <b>{fmt(queue.failed)}</b>
                  </div>
                </div>
              </>
            ) : (
              <b>—</b>
            )}
          </div>

          <div className="tile-card wide">
            <small>{t('WebSocket')}</small>
            <div className="kv">
              <div>
                <small>{t('Server connections')}</small>
                <b>{ws ? fmt(ws.connections) : '—'}</b>
                {ws && (
                  <small className={ws.up ? 'ok' : 'bad'}>
                    {ws.up ? t('Server up') : t('Server down')}
                  </small>
                )}
              </div>
              <div>
                <small>{t('Your connection')}</small>
                <b>{phaseName[phase]}</b>
              </div>
              <div>
                <small>{t('Delivery latency')}</small>
                <b>
                  {fmt(lastDelivery)}
                  {lastDelivery !== undefined && (
                    <span className="unit" dir="ltr">
                      ms
                    </span>
                  )}
                </b>
                {averageDelivery !== null && <small dir="ltr">≈ {fmt(averageDelivery)} ms</small>}
              </div>
              <div>
                <small>{t('Messages per minute')}</small>
                <b>{fmt(perMinute)}</b>
              </div>
              <div>
                <small>{t('Reconnects')}</small>
                <b>{fmt(reconnects)}</b>
              </div>
            </div>
          </div>
        </>
      ) : (
        <p className="note">{query.isError ? t('Status unavailable') : '…'}</p>
      )}
      <p className="note">
        {t(
          'Estimated from CPU, memory, latency, errors and queue age. A display heuristic, not a benchmark.',
        )}
      </p>
    </section>
  );
}
