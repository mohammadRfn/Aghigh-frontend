import { useMutation } from '@tanstack/react-query';
import { type KeyboardEvent, useRef, useState } from 'react';

import { useText } from '@/shared/i18n';
import { ErrorBox, useLimit } from '@/shared/ui/feedback';

import { newKey, type Ticket, tickets } from '../api/tickets';
const bodyMax = 5000;
/** Reply box. A failed send keeps its client_message_id, so Retry replays it instead of duplicating the message. */
export function Composer({ ticket, onSent }: { ticket: Ticket; onSent: (ticket: Ticket) => void }) {
  const t = useText(),
    wait = useLimit();
  const [body, setBody] = useState(''),
    [internal, setInternal] = useState(false),
    [after, setAfter] = useState('');
  const key = useRef(newKey());
  const can = ticket.can;
  const m = useMutation({
    mutationFn: () =>
      tickets.reply(ticket.id, {
        body: body.trim(),
        client_message_id: key.current,
        ...(internal ? { internal: true } : {}),
        ...(!internal && after ? { status: after } : {}),
      }),
    onSuccess: (r) => {
      key.current = newKey();
      setBody('');
      setAfter('');
      onSent(r.meta.ticket);
    },
  });
  const send = () => {
    if (body.trim() && !m.isPending && wait === 0) m.mutate();
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      send();
    }
  };
  if (!can?.reply) return null;
  return (
    <>
      <form
        className={'tk-composer' + (internal ? ' note' : '')}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          rows={4}
          maxLength={bodyMax}
          value={body}
          aria-label={internal ? t('Internal note') : t('Your reply')}
          placeholder={internal ? t('Only the support team sees notes') : t('Write your reply')}
          onKeyDown={onKey}
          onChange={(e) => {
            key.current = newKey();
            setBody(e.target.value);
          }}
        />
        <div className="tk-actions">
          <button className="primary" disabled={m.isPending || wait > 0 || !body.trim()}>
            {internal ? t('Add note') : t('Send reply')}
          </button>
          {can.note && (
            <label className="tk-check">
              <input
                type="checkbox"
                checked={internal}
                onChange={(e) => {
                  key.current = newKey();
                  setInternal(e.target.checked);
                }}
              />
              {t('Internal note')}
            </label>
          )}
          {can.set_status && !internal && (
            <label className="tk-inline">
              {t('After sending')}
              <select
                value={after}
                onChange={(e) => {
                  key.current = newKey();
                  setAfter(e.target.value);
                }}
              >
                <option value="">{t('Default (pending)')}</option>
                <option value="open">{t('Keep open')}</option>
                <option value="resolved">{t('Mark resolved')}</option>
              </select>
            </label>
          )}
          <small className="tk-count">
            {body.length} / {bodyMax}
          </small>
        </div>
      </form>
      {/* outside the form: its buttons are type=submit and would send the reply a second time */}
      <ErrorBox error={m.error} retry={body.trim() ? send : undefined} />
    </>
  );
}
