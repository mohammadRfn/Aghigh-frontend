import i18n from 'i18next';

import type { LiveStatus, LobbyMessage } from '../api/lobby';

export type Entry = LobbyMessage & { state?: 'sending' | 'failed' };

/** Confirmed messages by seq (ascending, newest `cap` kept), then the optimistic ones; a broadcast replaces its optimistic twin. */
export function mergeEntries(current: Entry[], incoming: LobbyMessage[], cap = 300): Entry[] {
  const confirmed = new Map<number, Entry>();
  const pending = new Map<string, Entry>();
  for (const e of current) {
    if (e.state) pending.set(e.client_message_id, e);
    else confirmed.set(e.seq, e);
  }
  for (const m of incoming) {
    pending.delete(m.client_message_id);
    confirmed.set(m.seq, m);
  }
  const sorted = [...confirmed.values()].sort((a, b) => a.seq - b.seq).slice(-cap);
  return [...sorted, ...pending.values()];
}

export type Level = 'calm' | 'busy' | 'strained' | 'overloaded';
export type Driver = 'cpu' | 'memory' | 'latency' | 'errors' | 'queue' | 'database' | 'redis';

export function levelOf(score: number): Level {
  if (score < 30) return 'calm';
  if (score < 60) return 'busy';
  if (score < 85) return 'strained';
  return 'overloaded';
}

/**
 * A DISPLAY heuristic, not a benchmark: every signal is mapped onto 0..100 with fixed reference points
 * (CPU and memory as is, 1000 ms p95 = 100, 10 % errors = 100, 30 s oldest queued job = 100, 50 ms
 * database or Redis round trip = 100) and the worst one is the pressure. null when nothing is readable.
 */
export function pressure(s: LiveStatus): { score: number; level: Level; driver: Driver } | null {
  const scale = (v: number | null | undefined, factor: number) =>
    v === null || v === undefined ? null : v * factor;
  const parts: [Driver, number | null][] = [
    ['cpu', scale(s.cpu.pct, 1)],
    ['memory', scale(s.memory?.pct, 1)],
    ['latency', scale(s.http?.p95_ms, 0.1)],
    ['errors', scale(s.http?.error_rate, 1000)],
    ['queue', scale(s.queue?.oldest_age_seconds, 100 / 30)],
    ['database', scale(s.latency.database_ms, 2)],
    ['redis', scale(s.latency.redis_ms, 2)],
  ];
  let best: [Driver, number] | null = null;
  for (const [driver, value] of parts)
    if (value !== null && Number.isFinite(value) && (!best || value > best[1]))
      best = [driver, value];
  if (!best) return null;
  const score = Math.round(Math.max(0, Math.min(100, best[1])));
  return { score, level: levelOf(score), driver: best[0] };
}

export function toneOf(pct: number): 'good' | 'warn' | 'bad' {
  if (pct < 60) return 'good';
  return pct < 85 ? 'warn' : 'bad';
}

/** SVG path of a series (a null breaks the line). `ceiling` fixes the top; default = the series maximum. */
export function sparkPath(values: (number | null)[], w: number, h: number, ceiling?: number) {
  if (values.length < 2) return '';
  const top = ceiling ?? Math.max(1, ...values.filter((v): v is number => v !== null));
  const step = w / (values.length - 1);
  let d = '';
  let open = false;
  values.forEach((v, i) => {
    if (v === null) {
      open = false;
      return;
    }
    const y = h - 2 - (Math.min(v, top) / top) * (h - 4);
    d += (open ? 'L' : 'M') + (i * step).toFixed(1) + ' ' + y.toFixed(1);
    open = true;
  });
  return d;
}

export function fmt(n: number | null | undefined, digits = 0) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat(i18n.language === 'fa' ? 'fa-IR' : 'en', {
    maximumFractionDigits: digits,
  }).format(n);
}

export function clock(iso: string) {
  return new Intl.DateTimeFormat(i18n.language === 'fa' ? 'fa-IR' : 'en', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export const newKey = () => 'lb_' + crypto.randomUUID().replaceAll('-', '');

export function reconnectDelay(code: number, attempt: number, rng = Math.random) {
  if (code >= 4000 && code < 4100) return null;
  if (code >= 4200 && code < 4300) return 0;
  return Math.floor(rng() * Math.min(30000, 1000 * 2 ** attempt));
}
