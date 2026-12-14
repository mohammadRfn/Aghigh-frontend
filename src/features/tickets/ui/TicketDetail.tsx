import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';

import { useSession } from '@/features/auth';
import { date, useText } from '@/shared/i18n';
import { ErrorBox, Loading, Modal, useLimit } from '@/shared/ui/feedback';

import {
  categories,
  type Category,
  priorities,
  type Priority,
  type Status,
  type Ticket,
  tickets,
} from '../api/tickets';
import { Composer } from './Composer';
import { PriorityBadge, Stars, StatusBadge, useLabels } from './parts';
import { Timeline } from './Timeline';
const refresh = 10_000;
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="tk-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
function CloseDialog({
  ticket,
  open,
  onOpen,
  onDone,
}: {
  ticket: Ticket;
  open: boolean;
  onOpen: (open: boolean) => void;
  onDone: (ticket: Ticket) => void;
}) {
  const t = useText(),
    wait = useLimit();
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => tickets.close(ticket.id, reason.trim()),
    onSuccess: (r) => {
      onDone(r.data);
      onOpen(false);
    },
  });
  return (
    <Modal open={open} onOpen={onOpen} title={t('Close this ticket?')}>
      <p>{t('A closed ticket cannot receive more replies. You can open a new ticket anytime.')}</p>
      <label>
        {t('Reason (optional)')}
        <textarea
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
        />
      </label>
      <button
        className="danger"
        disabled={m.isPending || wait > 0}
        onClick={() => {
          m.mutate();
        }}
      >
        {t('Close ticket')}
      </button>
      <ErrorBox error={m.error} />
    </Modal>
  );
}
function Rating({ ticket, onDone }: { ticket: Ticket; onDone: (ticket: Ticket) => void }) {
  const t = useText(),
    wait = useLimit();
  const [value, setValue] = useState(0),
    [comment, setComment] = useState('');
  const m = useMutation({
    mutationFn: () => tickets.rate(ticket.id, value, comment.trim()),
    onSuccess: (r) => {
      onDone(r.data);
    },
  });
  if (ticket.rating)
    return (
      <section className="tk-card">
        <h2>{t('Your rating')}</h2>
        <Stars value={ticket.rating} readOnly />
        {ticket.rating_comment && <p>{ticket.rating_comment}</p>}
      </section>
    );
  if (!ticket.can?.rate) return null;
  return (
    <section className="tk-card">
      <h2>{t('How was our support?')}</h2>
      <Stars value={value} onChange={setValue} />
      <label>
        {t('Comment (optional)')}
        <textarea
          rows={2}
          maxLength={500}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
          }}
        />
      </label>
      <button
        className="primary"
        disabled={!value || m.isPending || wait > 0}
        onClick={() => {
          m.mutate();
        }}
      >
        {t('Send rating')}
      </button>
      <ErrorBox error={m.error} />
    </section>
  );
}
export function TicketDetail({ id }: { id: string }) {
  const t = useText(),
    labels = useLabels(),
    qc = useQueryClient(),
    user = useSession((s) => s.user);
  const [closing, setClosing] = useState(false);
  const q = useQuery({
    queryKey: ['ticket', id],
    queryFn: ({ signal }) => tickets.get(id, signal),
    refetchInterval: refresh,
  });
  const thread = useQuery({
    queryKey: ['ticket-entries', id],
    queryFn: ({ signal }) => tickets.timeline(id, signal),
    refetchInterval: refresh,
  });
  const ticket = q.data?.data;
  const staffView = ticket?.requester_id !== undefined;
  const staff = useQuery({
    queryKey: ['ticket-staff'],
    queryFn: () => tickets.staff(),
    enabled: ticket?.can?.assign_others === true,
    staleTime: 60_000,
  });
  const apply = (next: Ticket) => {
    qc.setQueryData(['ticket', id], { data: next });
    void qc.invalidateQueries({ queryKey: ['ticket-entries', id] });
    void qc.invalidateQueries({ queryKey: ['tickets'] });
    void qc.invalidateQueries({ queryKey: ['tickets-summary'] });
  };
  const act = useMutation({
    mutationFn: (run: () => Promise<{ data: Ticket }>) => run(),
    onSuccess: (r) => {
      apply(r.data);
    },
  });
  const wait = useLimit();
  if (q.isPending) return <Loading />;
  if (!ticket) return <ErrorBox error={q.error} retry={q.refetch} />;
  const can = ticket.can,
    mine = ticket.assigned_agent_id === user?.id;
  const back = user?.role === 'support_agent' ? '/support' : '/tickets';
  const busy = act.isPending || wait > 0;
  return (
    <section className="tk-page tk-detail">
      <Link to={back} className="tk-back">
        <ArrowLeft size={16} /> {user?.role === 'support_agent' ? t('Support desk') : t('Tickets')}
      </Link>
      <header className="tk-head">
        <div>
          <h1>
            <span className="tk-num">#{ticket.number}</span> {ticket.subject}
          </h1>
          <p className="tk-badges">
            <StatusBadge status={ticket.status} staff={staffView} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.overdue && <span className="tk-badge tk-overdue">{t('Overdue')}</span>}
            {ticket.awaiting === 'requester' && !staffView && (
              <span className="tk-hint">{t('Support is waiting for your answer')}</span>
            )}
            {ticket.awaiting === 'staff' && !staffView && (
              <span className="tk-hint">{t('Waiting for the support team')}</span>
            )}
          </p>
        </div>
        <div className="tk-actions">
          {can?.reopen && (
            <button
              disabled={busy}
              onClick={() => {
                act.mutate(() => tickets.reopen(ticket.id));
              }}
            >
              {t('Reopen')}
            </button>
          )}
          {can?.close && (
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                setClosing(true);
              }}
            >
              {t('Close ticket')}
            </button>
          )}
        </div>
      </header>
      <ErrorBox error={act.error} />
      <div className="tk-layout">
        <div className="tk-main">
          {thread.isPending && <Loading />}
          <ErrorBox error={thread.error} retry={thread.refetch} />
          {thread.data && <Timeline entries={thread.data} staff={staffView} me={user?.id} />}
          {ticket.status === 'closed' && (
            <p className="tk-closed" role="status">
              {t('This ticket is closed.')}
            </p>
          )}
          <Composer ticket={ticket} onSent={apply} />
          <Rating ticket={ticket} onDone={apply} />
        </div>
        <aside className="tk-side">
          <section className="tk-card">
            <h2>{t('Details')}</h2>
            <dl>
              <Fact label={t('Created')}>{date(ticket.created_at)}</Fact>
              <Fact label={t('Last activity')}>{date(ticket.last_activity_at)}</Fact>
              <Fact label={t('Category')}>
                {can?.set_priority ? (
                  <select
                    value={ticket.category}
                    disabled={busy}
                    aria-label={t('Category')}
                    onChange={(e) => {
                      const category = e.target.value as Category;
                      act.mutate(() => tickets.update(ticket.id, { category }));
                    }}
                  >
                    {categories.options.map((c) => (
                      <option key={c} value={c}>
                        {labels.category[c]}
                      </option>
                    ))}
                  </select>
                ) : (
                  labels.category[ticket.category]
                )}
              </Fact>
              {can?.set_priority && (
                <Fact label={t('Priority')}>
                  <select
                    value={ticket.priority}
                    disabled={busy}
                    aria-label={t('Priority')}
                    onChange={(e) => {
                      const priority = e.target.value as Priority;
                      act.mutate(() => tickets.update(ticket.id, { priority }));
                    }}
                  >
                    {priorities.options.map((p) => (
                      <option key={p} value={p}>
                        {labels.priority[p]}
                      </option>
                    ))}
                  </select>
                </Fact>
              )}
              {can?.set_status && ticket.status !== 'closed' && (
                <Fact label={t('Status')}>
                  <select
                    value={ticket.status}
                    disabled={busy}
                    aria-label={t('Status')}
                    onChange={(e) => {
                      const status = e.target.value as Status;
                      act.mutate(() => tickets.update(ticket.id, { status }));
                    }}
                  >
                    {(['open', 'pending', 'resolved'] as const).map((s) => (
                      <option key={s} value={s}>
                        {labels.statusStaff[s]}
                      </option>
                    ))}
                  </select>
                </Fact>
              )}
              {staffView && (
                <>
                  <Fact label={t('Requester')}>{ticket.requester_email ?? '—'}</Fact>
                  {ticket.first_response_due_at && !ticket.first_responded_at && (
                    <Fact label={t('First response due')}>
                      {date(ticket.first_response_due_at)}
                    </Fact>
                  )}
                  {ticket.first_responded_at && (
                    <Fact label={t('First response')}>{date(ticket.first_responded_at)}</Fact>
                  )}
                  <Fact label={t('Assignee')}>
                    {ticket.assigned_agent_email ?? t('Unassigned')}
                  </Fact>
                </>
              )}
              {ticket.rating && (
                <Fact label={t('Rating')}>
                  <Stars value={ticket.rating} readOnly />
                </Fact>
              )}
            </dl>
            {can?.assign && (
              <div className="tk-actions">
                {!ticket.assigned_agent_id && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      act.mutate(() => tickets.assign(ticket.id, 'me'));
                    }}
                  >
                    {t('Take this ticket')}
                  </button>
                )}
                {mine && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      act.mutate(() => tickets.assign(ticket.id, null));
                    }}
                  >
                    {t('Release')}
                  </button>
                )}
              </div>
            )}
            {can?.assign_others && (
              <label>
                {t('Assign to')}
                <select
                  value={ticket.assigned_agent_id ?? ''}
                  disabled={busy || !staff.data}
                  onChange={(e) => {
                    const value = e.target.value || null;
                    act.mutate(() => tickets.assign(ticket.id, value));
                  }}
                >
                  <option value="">{t('Unassigned')}</option>
                  {staff.data?.data.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.email}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        </aside>
      </div>
      <CloseDialog ticket={ticket} open={closing} onOpen={setClosing} onDone={apply} />
    </section>
  );
}
