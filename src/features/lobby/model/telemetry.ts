import { create } from 'zustand';

import type { LiveStatus } from '../api/lobby';

export type Phase = 'off' | 'connecting' | 'live' | 'reconnecting' | 'blocked';

type Stats = {
  phase: Phase;
  reconnects: number;
  connectedAt: number | null;
  /** epoch ms of every lobby broadcast this tab received (pruned to the last minute when a new one arrives) */
  received: number[];
  /** the last 20 send -> own broadcast round trips, in ms (what a user actually feels) */
  deliveries: number[];
  /** the last 60 status samples (about two minutes at one every 2 s) */
  history: LiveStatus[];
  setPhase: (phase: Phase) => void;
  note: () => void;
  delivered: (ms: number) => void;
  pushStatus: (status: LiveStatus) => void;
};

export const useLobbyStats = create<Stats>((set) => ({
  phase: 'off',
  reconnects: 0,
  connectedAt: null,
  received: [],
  deliveries: [],
  history: [],
  setPhase: (phase) => {
    set((s) => ({
      phase,
      reconnects:
        phase === 'reconnecting' && s.phase !== 'reconnecting' ? s.reconnects + 1 : s.reconnects,
      connectedAt: phase === 'live' ? (s.phase === 'live' ? s.connectedAt : Date.now()) : null,
    }));
  },
  note: () => {
    set((s) => ({ received: [...s.received.filter((t) => t > Date.now() - 60000), Date.now()] }));
  },
  delivered: (ms) => {
    set((s) => ({ deliveries: [...s.deliveries, ms].slice(-20) }));
  },
  pushStatus: (status) => {
    set((s) =>
      s.history.at(-1)?.collected_at === status.collected_at
        ? s
        : { history: [...s.history, status].slice(-60) },
    );
  },
}));
