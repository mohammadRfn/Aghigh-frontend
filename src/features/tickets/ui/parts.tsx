import { Star } from 'lucide-react';

import { useText } from '@/shared/i18n';

import type { Category, Priority, Status } from '../api/tickets';
export function useLabels() {
  const t = useText();
  return {
    status: {
      open: t('Open'),
      pending: t('Waiting for you'),
      resolved: t('Resolved'),
      closed: t('Closed'),
    } satisfies Record<Status, string>,
    statusStaff: {
      open: t('Open'),
      pending: t('Pending'),
      resolved: t('Resolved'),
      closed: t('Closed'),
    } satisfies Record<Status, string>,
    priority: {
      low: t('Low'),
      normal: t('Normal'),
      high: t('High'),
      urgent: t('Urgent'),
    } satisfies Record<Priority, string>,
    category: {
      order: t('Order'),
      payment: t('Payment'),
      account: t('Account'),
      product: t('Product'),
      technical: t('Technical'),
      other: t('Other'),
    } satisfies Record<Category, string>,
  };
}
export function StatusBadge({ status, staff = false }: { status: Status; staff?: boolean }) {
  const labels = useLabels();
  return (
    <span className={'tk-badge tk-s-' + status}>
      {(staff ? labels.statusStaff : labels.status)[status]}
    </span>
  );
}
export function PriorityBadge({ priority }: { priority: Priority }) {
  const labels = useLabels();
  return <span className={'tk-badge tk-p-' + priority}>{labels.priority[priority]}</span>;
}
export function Stars({
  value,
  onChange,
  readOnly = false,
}: {
  value: number;
  onChange?: (value: number) => void;
  readOnly?: boolean;
}) {
  const t = useText();
  return (
    <span className="tk-stars" role={readOnly ? 'img' : 'radiogroup'} aria-label={t('Rating')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role={readOnly ? undefined : 'radio'}
          aria-checked={readOnly ? undefined : value === n}
          aria-label={String(n)}
          disabled={readOnly}
          className={n <= value ? 'on' : ''}
          onClick={() => {
            onChange?.(n);
          }}
        >
          <Star size={20} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </span>
  );
}
