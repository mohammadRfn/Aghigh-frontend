import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';

import { date, useText } from '@/shared/i18n';

import type { Message } from '../api/chat';
export function Transcript({ messages, me }: { messages: Message[]; me: string | undefined }) {
  const t = useText();
  const parent = useRef<HTMLDivElement>(null); // This component reads the virtualizer's mutable measurement cache on every render.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: messages.length,
    getScrollElement: () => parent.current,
    estimateSize: () => 94,
    overscan: 8,
    getItemKey: (i) => messages[i]?.seq ?? i,
  });
  return (
    <>
      <div className="thread" role="log" aria-live="polite" ref={parent}>
        <div style={{ height: virtual.getTotalSize(), position: 'relative' }}>
          {virtual.getVirtualItems().map((row) => {
            const m = messages[row.index];
            if (!m) return null;
            const prev = messages[row.index - 1];
            const day = new Date(m.created_at).toLocaleDateString(
              document.documentElement.lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en',
            );
            const grouped =
              prev?.sender_id === m.sender_id &&
              prev.created_at.slice(0, 10) === m.created_at.slice(0, 10);
            return (
              <div
                key={row.key}
                ref={virtual.measureElement}
                data-index={row.index}
                className="virtual-message"
                style={{ transform: 'translateY(' + String(row.start) + 'px)' }}
              >
                {prev?.created_at.slice(0, 10) !== m.created_at.slice(0, 10) && <time>{day}</time>}
                <article className={m.sender_id === me ? 'mine' : 'theirs'}>
                  {!grouped && (
                    <small>
                      {m.sender_id === me
                        ? t('You')
                        : m.sender_role === 'customer'
                          ? t('Customer')
                          : t('Support')}{' '}
                      · {date(m.created_at)}
                    </small>
                  )}
                  <p>{m.body}</p>
                </article>
              </div>
            );
          })}
        </div>
      </div>
      {messages.length > 0 && (
        <button
          onClick={() => {
            virtual.scrollToIndex(messages.length - 1, { align: 'end' });
          }}
        >
          {t('Latest message')}
        </button>
      )}
    </>
  );
}
