import { createFileRoute, Link } from '@tanstack/react-router';

import { useText } from '@/shared/i18n';
export const Route = createFileRoute('/403')({ component: Forbidden });
function Forbidden() {
  const t = useText();
  return (
    <section>
      <h1>403</h1>
      <p>{t('Access denied')}</p>
      <Link to="/">AGHIGH</Link>
    </section>
  );
}
