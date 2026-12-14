import { useState } from 'react';

import { useSession } from '@/features/auth';
import { useText } from '@/shared/i18n';

import type { Scope } from '../api/tickets';
import { Board } from './Board';
import { NewTicket } from './NewTicket';
/** /tickets: customers and administrators open tickets for support; administrators also see the whole desk. */
export function Tickets() {
  const t = useText(),
    admin = useSession((s) => s.user?.role) === 'admin';
  const [creating, setCreating] = useState(false);
  const scopes: Scope[] = admin ? ['mine', 'queue', 'assigned', 'all'] : ['mine'];
  return (
    <section className="tk-page">
      <header className="tk-head">
        <div>
          <h1>{t('Support tickets')}</h1>
          <p>{t('Open a ticket and our support team will answer here.')}</p>
        </div>
        {!creating && (
          <button
            className="primary"
            onClick={() => {
              setCreating(true);
            }}
          >
            {t('New ticket')}
          </button>
        )}
      </header>
      {creating && (
        <NewTicket
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
      <Board scopes={scopes} initial="mine" />
    </section>
  );
}
