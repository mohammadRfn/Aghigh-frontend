import type { Message } from './api/chat';
export function mergeMessages(...pages: Message[][]) {
  const byKey = new Map<string, Message>();
  for (const m of pages.flat()) byKey.set(m.conversation_id + ':' + String(m.seq), m);
  return [...byKey.values()].sort(
    (a, b) => a.conversation_id.localeCompare(b.conversation_id) || a.seq - b.seq,
  );
}
export function hasGap(last: number, next: number) {
  return next > last + 1;
}
export function reconnectDelay(code: number, attempt: number, rng = Math.random) {
  if (code >= 4000 && code < 4100) return null;
  if (code >= 4200 && code < 4300) return 0;
  return Math.floor(rng() * Math.min(30000, 1000 * 2 ** attempt));
}
export async function fill<T extends { seq: number }>(
  after: number,
  fetchPage: (n: number) => Promise<{ data: T[]; meta: { has_more: boolean } }>,
  apply: (batch: T[]) => void,
) {
  for (;;) {
    const page = await fetchPage(after);
    apply(page.data);
    if (!page.meta.has_more) return;
    const next = page.data.at(-1)?.seq;
    if (next === undefined || next <= after) throw new Error('Invalid sequence page');
    after = next;
  }
}
