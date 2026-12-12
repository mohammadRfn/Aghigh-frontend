import './lobby.css';

import { useSession } from '@/features/auth';
import { useText } from '@/shared/i18n';

import { ChatRoom } from './ChatRoom';
import { StatusPanel } from './StatusPanel';

export function Lobby() {
  const t = useText();
  const userId = useSession((s) => s.user?.id ?? 'guest');
  return (
    <section className="lobby">
      <header className="section-head">
        <div>
          <small>AGHIGH / LOBBY</small>
          <h1>{t('Lobby')}</h1>
        </div>
      </header>
      <div className="lobby-grid">
        <ChatRoom key={userId} />
        <StatusPanel />
      </div>
    </section>
  );
}
