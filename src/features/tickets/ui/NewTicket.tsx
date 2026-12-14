import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type SyntheticEvent, useRef, useState } from 'react';

import { useSession } from '@/features/auth';
import { useText } from '@/shared/i18n';
import { ErrorBox, useLimit } from '@/shared/ui/feedback';

import { categories, type Category, newKey, type Priority, tickets } from '../api/tickets';
import { useLabels } from './parts';
const subjectMax = 200,
  bodyMax = 5000;
export function NewTicket({ onClose }: { onClose: () => void }) {
  const t = useText(),
    labels = useLabels(),
    wait = useLimit(),
    qc = useQueryClient(),
    navigate = useNavigate(),
    admin = useSession((s) => s.user?.role) === 'admin';
  const [subject, setSubject] = useState(''),
    [body, setBody] = useState(''),
    [category, setCategory] = useState<Category>('order'),
    [priority, setPriority] = useState<Priority>('normal');
  // One key per content: a manual retry replays it, an edit gets a new one (same key + other content is a 409).
  const key = useRef(newKey());
  const m = useMutation({
    mutationFn: () =>
      tickets.open({
        subject: subject.trim(),
        body: body.trim(),
        category,
        priority,
        client_request_id: key.current,
      }),
    onSuccess: (r) => {
      qc.setQueryData(['ticket', r.data.id], r);
      void qc.invalidateQueries({ queryKey: ['tickets'] });
      void qc.invalidateQueries({ queryKey: ['tickets-summary'] });
      onClose();
      void navigate({ to: '/tickets/$id', params: { id: r.data.id } });
    },
  });
  const edit = <T,>(set: (value: T) => void) => {
    return (value: T) => {
      key.current = newKey();
      set(value);
    };
  };
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    if (subject.trim() && body.trim()) m.mutate();
  };
  const priorities: Priority[] = admin
    ? ['low', 'normal', 'high', 'urgent']
    : ['low', 'normal', 'high'];
  return (
    <>
      <form className="tk-new" onSubmit={submit}>
        <h2>{t('New ticket')}</h2>
        <label>
          {t('Subject')}
          <input
            required
            maxLength={subjectMax}
            value={subject}
            onChange={(e) => {
              edit(setSubject)(e.target.value);
            }}
          />
        </label>
        <div className="tk-row">
          <label>
            {t('Category')}
            <select
              value={category}
              onChange={(e) => {
                edit(setCategory)(categories.parse(e.target.value));
              }}
            >
              {categories.options.map((c) => (
                <option key={c} value={c}>
                  {labels.category[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Priority')}
            <select
              value={priority}
              onChange={(e) => {
                edit(setPriority)(e.target.value as Priority);
              }}
            >
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {labels.priority[p]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          {t('Describe the problem')}
          <textarea
            required
            rows={7}
            maxLength={bodyMax}
            value={body}
            onChange={(e) => {
              edit(setBody)(e.target.value);
            }}
          />
          <small className="tk-count">
            {body.length} / {bodyMax}
          </small>
        </label>
        <div className="tk-actions">
          <button
            className="primary"
            disabled={m.isPending || wait > 0 || !subject.trim() || !body.trim()}
          >
            {t('Send ticket')}
          </button>
          <button type="button" onClick={onClose}>
            {t('Cancel')}
          </button>
        </div>
      </form>
      <ErrorBox error={m.error} />
    </>
  );
}
