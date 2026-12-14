import { lazy, Suspense, useState } from 'react';

import { useText } from '@/shared/i18n';

import { Board } from './Board';
const Chat = lazy(() => import('@/features/chat').then((m) => ({ default: m.Console })));
/** /support: the support team's desk. Tickets first, the live chat console stays one tab away. */
export function Desk() {
  const t = useText();
  const [tab, setTab] = useState<'tickets' | 'chat'>('tickets');
  return (
    <section className="tk-page">
      <header className="tk-head">
        <div>
          <h1>{t('Support desk')}</h1>
          <p>{t('Answer tickets and live conversations in one place.')}</p>
        </div>
      </header>
      <div className="rail">
        {(
          [
            ['tickets', t('Tickets')],
            ['chat', t('Live chat')],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'tickets' ? (
        <Board scopes={['queue', 'assigned', 'all']} initial="queue" />
      ) : (
        <Suspense>
          <Chat agent />
        </Suspense>
      )}
    </section>
  );
}
