import { describe, expect, it } from 'vitest';

import type { LiveStatus, LobbyMessage } from '@/features/lobby/api/lobby';
import {
  type Entry,
  levelOf,
  mergeEntries,
  pressure,
  reconnectDelay,
  sparkPath,
  toneOf,
} from '@/features/lobby/model/lobby';
import { useLobbyStats } from '@/features/lobby/model/telemetry';

const message = (seq: number, key = 'k' + String(seq)): LobbyMessage => ({
  seq,
  handle: 'AB12',
  role: 'customer',
  body: 'm' + String(seq),
  client_message_id: key,
  created_at: '2026-12-01T10:00:00.000Z',
});
const status = (patch: Partial<LiveStatus> = {}): LiveStatus => ({
  collected_at: '2026-12-01T10:00:00.000Z',
  cpu: { load1: 0.2, cores: 2, pct: 10 },
  memory: { used_mb: 100, limit_mb: 1000, pct: 10 },
  latency: { redis_ms: 1, database_ms: 2 },
  http: { rps: 5, error_rate: 0, p95_ms: 80, window_seconds: 2 },
  queue: {
    backlog: 0,
    pending: 0,
    by_queue: {},
    oldest_age_seconds: 0,
    estimated_wait_seconds: 0,
    failed: 0,
  },
  websocket: { up: true, connections: 3 },
  ...patch,
});

describe('mergeEntries', () => {
  it('orders by seq, dedupes and keeps the newest cap', () => {
    const merged = mergeEntries([message(2), message(1)], [message(3), message(2)], 2);
    expect(merged.map((m) => m.seq)).toEqual([2, 3]);
  });
  it('replaces an optimistic message with its broadcast by client_message_id', () => {
    const optimistic: Entry = { ...message(0, 'mine'), state: 'sending' };
    const merged = mergeEntries([message(1), optimistic], [message(2, 'mine')]);
    expect(merged.map((m) => [m.seq, m.state])).toEqual([
      [1, undefined],
      [2, undefined],
    ]);
  });
  it('keeps unconfirmed messages after the confirmed ones', () => {
    const failed: Entry = { ...message(0, 'x'), state: 'failed' };
    expect(mergeEntries([failed, message(5)], []).map((m) => m.state ?? 'ok')).toEqual([
      'ok',
      'failed',
    ]);
  });
});

describe('pressure', () => {
  it('is the worst signal and names it', () => {
    expect(pressure(status())).toEqual({ score: 10, level: 'calm', driver: 'cpu' });
    expect(
      pressure(status({ http: { rps: 50, error_rate: 0.02, p95_ms: 900, window_seconds: 2 } })),
    ).toEqual({
      score: 90,
      level: 'overloaded',
      driver: 'latency',
    });
    expect(
      pressure(
        status({
          queue: {
            backlog: 9,
            pending: 9,
            by_queue: {},
            oldest_age_seconds: 15,
            estimated_wait_seconds: null,
            failed: 0,
          },
        }),
      )?.driver,
    ).toBe('queue');
  });
  it('ignores unreadable sources and clamps to 100', () => {
    expect(pressure(status({ cpu: { load1: 9, cores: 1, pct: 900 } }))?.score).toBe(100);
    const none = status({
      cpu: { load1: null, cores: null, pct: null },
      memory: null,
      latency: { redis_ms: null, database_ms: null },
      http: null,
      queue: null,
    });
    expect(pressure(none)).toBeNull();
  });
  it('maps scores to levels and tones at the documented edges', () => {
    expect([0, 29, 30, 59, 60, 84, 85, 100].map(levelOf)).toEqual([
      'calm',
      'calm',
      'busy',
      'busy',
      'strained',
      'strained',
      'overloaded',
      'overloaded',
    ]);
    expect([0, 59, 60, 84, 85].map(toneOf)).toEqual(['good', 'good', 'warn', 'warn', 'bad']);
  });
});

describe('sparkPath', () => {
  it('needs two points and breaks the line at nulls', () => {
    expect(sparkPath([1], 100, 20)).toBe('');
    expect(sparkPath([0, 10], 100, 20)).toBe('M0.0 18.0L100.0 2.0');
    expect(sparkPath([10, null, 10], 100, 20, 10)).toBe('M0.0 2.0M100.0 2.0');
  });
});

describe('reconnectDelay', () => {
  it('stops on config errors, retries at once on 42xx and backs off with jitter otherwise', () => {
    expect(reconnectDelay(4001, 0)).toBeNull();
    expect(reconnectDelay(4200, 3)).toBe(0);
    expect(reconnectDelay(4100, 2, () => 0.5)).toBe(2000);
    expect(reconnectDelay(4100, 20, () => 0.999)).toBeLessThan(30000);
  });
});

describe('telemetry store', () => {
  it('counts reconnects once per outage and keeps the last 20 deliveries', () => {
    const s = useLobbyStats.getState();
    s.setPhase('live');
    s.setPhase('reconnecting');
    s.setPhase('reconnecting');
    expect(useLobbyStats.getState().reconnects).toBe(1);
    for (let i = 0; i < 25; i++) s.delivered(i);
    expect(useLobbyStats.getState().deliveries).toHaveLength(20);
  });
});
