import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { date, useText } from '@/shared/i18n';
import { Empty, ErrorBox, Loading } from '@/shared/ui/feedback';

import {
  type Priority,
  type Scope,
  type Status,
  statuses,
  type Ticket,
  tickets,
} from '../api/tickets';
import { PriorityBadge, StatusBadge, useLabels } from './parts';
const refresh = 20_000;
function Row({ ticket, staff }: { ticket: Ticket; staff: boolean }) {
  const t = useText(),
    labels = useLabels();
  return (
    <Link to="/tickets/$id" params={{ id: ticket.id }} className="tk-row-item">
      <span className="tk-num">#{ticket.number}</span>
      <span className="tk-subject">
        <b>{ticket.subject}</b>
        <small>
          {labels.category[ticket.category]} · {date(ticket.last_activity_at)}
          {staff && ticket.requester_email ? ' · ' + ticket.requester_email : ''}
        </small>
      </span>
      <span className="tk-meta">
        {ticket.overdue && <span className="tk-badge tk-overdue">{t('Overdue')}</span>}
        {staff && ticket.status !== 'closed' && !ticket.assigned_agent_id && (
          <span className="tk-badge tk-free">{t('Unassigned')}</span>
        )}
        <PriorityBadge priority={ticket.priority} />
        <StatusBadge status={ticket.status} staff={staff} />
      </span>
    </Link>
  );
}
/** The unassigned queue only ever holds open and pending tickets, so other status chips would always be empty there. */
const queueStatuses: Status[] = ['open', 'pending'];

/** Ticket list with scope tabs, status chips, filters and search; staff scopes also show the desk counters. */
export function Board({ scopes, initial }: { scopes: Scope[]; initial: Scope }) {
  const t = useText(),
    labels = useLabels();
  const [scope, setScope] = useState<Scope>(initial),
    [status, setStatus] = useState(''),
    [priority, setPriority] = useState(''),
    [overdue, setOverdue] = useState(false),
    [input, setInput] = useState(''),
    [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(input.trim());
    }, 400);
    return () => {
      clearTimeout(timer);
    };
  }, [input]);
  const staff = scope !== 'mine';
  const sum = useQuery({
    queryKey: ['tickets-summary'],
    queryFn: ({ signal }) => tickets.summary(signal),
    refetchInterval: refresh,
  });
  const list = useInfiniteQuery({
    queryKey: ['tickets', scope, status, priority, q, overdue],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      tickets.list(
        {
          scope,
          ...(status ? { status } : {}),
          ...(priority ? { priority } : {}),
          ...(q ? { q } : {}),
          overdue: staff && overdue,
          cursor: pageParam,
        },
        signal,
      ),
    getNextPageParam: (p) => p.meta.next_cursor,
    refetchInterval: refresh,
  });
  const desk = sum.data?.data.desk,
    counts = scope === 'mine' ? sum.data?.data.mine : desk,
    names: Record<Scope, string> = {
      mine: t('My tickets'),
      queue: t('Unassigned queue'),
      assigned: t('Assigned to me'),
      all: t('All tickets'),
    },
    badge = (s: Scope) =>
      s === 'queue' ? desk?.queue : s === 'assigned' ? desk?.assigned_to_me : undefined;
  const rows = list.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <div className="tk-board">
      {scopes.length > 1 && (
        <div className="rail" aria-label={t('Ticket lists')}>
          {scopes.map((s) => (
            <button
              key={s}
              aria-pressed={scope === s}
              onClick={() => {
                setScope(s);
                setStatus('');
              }}
            >
              {names[s]}
              {badge(s) ? <b className="tk-count-badge">{badge(s)}</b> : null}
            </button>
          ))}
        </div>
      )}
      {staff && desk && (
        <div className="tk-stats">
          {(
            [
              [t('Unassigned queue'), desk.queue, 'queue'],
              [t('Assigned to me'), desk.assigned_to_me, 'assigned'],
              [t('Overdue'), desk.overdue, 'overdue'],
              [t('Open'), desk.open, 'open'],
              [t('Pending'), desk.pending, 'pending'],
            ] as const
          ).map(([label, n, key]) => (
            <div key={key} className={'tk-stat' + (key === 'overdue' && n > 0 ? ' alert' : '')}>
              <b>{n}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      )}
      <div className="rail">
        <button
          aria-pressed={!status}
          onClick={() => {
            setStatus('');
          }}
        >
          {t('All')}
        </button>
        {statuses.options
          .filter((s: Status) => scope !== 'queue' || queueStatuses.includes(s))
          .map((s: Status) => (
            <button
              key={s}
              aria-pressed={status === s}
              onClick={() => {
                setStatus(s);
              }}
            >
              {labels.statusStaff[s]}
              {counts && scope !== 'queue' ? <b className="tk-count-badge">{counts[s]}</b> : null}
            </button>
          ))}
      </div>
      <div className="tk-filters">
        <input
          type="search"
          value={input}
          maxLength={100}
          placeholder={staff ? t('Search subject, number or email') : t('Search subject or number')}
          aria-label={t('Search')}
          onChange={(e) => {
            setInput(e.target.value);
          }}
        />
        <select
          value={priority}
          aria-label={t('Priority')}
          onChange={(e) => {
            setPriority(e.target.value);
          }}
        >
          <option value="">{t('Any priority')}</option>
          {(['urgent', 'high', 'normal', 'low'] as Priority[]).map((p) => (
            <option key={p} value={p}>
              {labels.priority[p]}
            </option>
          ))}
        </select>
        {staff && (
          <label className="tk-check">
            <input
              type="checkbox"
              checked={overdue}
              onChange={(e) => {
                setOverdue(e.target.checked);
              }}
            />
            {t('Overdue only')}
          </label>
        )}
      </div>
      {list.isPending && <Loading />}
      <ErrorBox error={list.error} retry={list.refetch} />
      <div className="tk-list">
        {rows.map((ticket) => (
          <Row key={ticket.id} ticket={ticket} staff={staff} />
        ))}
      </div>
      {list.data && rows.length === 0 && <Empty>{t('No tickets here')}</Empty>}
      {list.hasNextPage && (
        <button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          {t('Load more')}
        </button>
      )}
    </div>
  );
}
