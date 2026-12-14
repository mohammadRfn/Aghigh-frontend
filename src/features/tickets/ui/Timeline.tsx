import { date, useText } from '@/shared/i18n';

import type { Entry, Status } from '../api/tickets';
import { useLabels } from './parts';
const str = (value: unknown) => (typeof value === 'string' ? value : '');
function useEventText() {
  const t = useText(),
    labels = useLabels();
  const status = (value: unknown) => labels.statusStaff[str(value) as Status] || str(value);
  const priority = (value: unknown) =>
    labels.priority[str(value) as keyof typeof labels.priority] || str(value);
  const category = (value: unknown) =>
    labels.category[str(value) as keyof typeof labels.category] || str(value);
  return (e: Entry): string => {
    const m = e.meta ?? {};
    switch (e.event) {
      case 'status_changed':
        return t('Status changed') + ': ' + status(m.from) + ' → ' + status(m.to);
      case 'reopened':
        return t('Ticket reopened');
      case 'closed': {
        const by = str(m.by),
          reason = str(m.reason);
        const who =
          by === 'requester'
            ? t('Closed by the requester')
            : by === 'system'
              ? t('Closed automatically after being resolved')
              : t('Closed by support');
        return reason ? who + ' · ' + reason : who;
      }
      case 'assigned':
        return t('Ticket assigned');
      case 'unassigned':
        return t('Ticket unassigned');
      case 'priority_changed':
        return t('Priority changed') + ': ' + priority(m.from) + ' → ' + priority(m.to);
      case 'category_changed':
        return t('Category changed') + ': ' + category(m.from) + ' → ' + category(m.to);
      case 'rated':
        return t('Rated') + ': ' + String(m.rating) + ' / 5';
      default:
        return e.event ?? '';
    }
  };
}
/** The conversation: messages as bubbles (own lines on the start side), notes marked, events as thin lines. */
export function Timeline({
  entries,
  staff,
  me,
}: {
  entries: Entry[];
  staff: boolean;
  me: string | undefined;
}) {
  const t = useText(),
    eventText = useEventText();
  const roles: Record<string, string> = {
    customer: t('Customer'),
    admin: t('Administrator'),
    support_agent: t('Support'),
    system: t('System'),
  };
  return (
    <ol className="tk-timeline" aria-label={t('Conversation')}>
      {entries.map((e) => {
        if (e.kind === 'event')
          return (
            <li key={e.id} className="tk-event">
              <span>{eventText(e)}</span>
              <time dateTime={e.created_at}>{date(e.created_at)}</time>
            </li>
          );
        const mine = staff ? e.author_id === me : e.from_requester;
        const author = mine
          ? t('You')
          : e.from_requester
            ? t('Customer')
            : staff
              ? (roles[e.author_role] ?? e.author_role)
              : t('Support');
        return (
          <li
            key={e.id}
            className={'tk-msg' + (mine ? ' mine' : '') + (e.kind === 'note' ? ' note' : '')}
          >
            <header>
              <b>{author}</b>
              {e.kind === 'note' && <span className="tk-badge tk-note">{t('Internal note')}</span>}
              <time dateTime={e.created_at}>{date(e.created_at)}</time>
            </header>
            <p>{e.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
