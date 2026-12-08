import { useMutation } from '@tanstack/react-query';

import { logout, useSession } from '@/features/auth';
import { toggleLanguage, useText } from '@/shared/i18n';
import { ThemeToggle } from '@/shared/ui/controls';
import { ErrorBox, useLimit } from '@/shared/ui/feedback';
export function Account() {
  const t = useText(),
    wait = useLimit(),
    user = useSession((s) => s.user);
  const m = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      location.assign('/');
    },
  });
  return (
    <section className="panel auth">
      <small>AGHIGH ID</small>
      <h1>{user?.name}</h1>
      <p>{user?.email}</p>
      <p>
        {user?.role} · {user?.email_verified ? t('Verified') : t('Unverified')}
      </p>
      <div className="stack">
        <ThemeToggle />
        <button onClick={toggleLanguage}>{t('Switch language')}</button>
        <button
          className="danger"
          disabled={m.isPending || !!wait}
          onClick={() => {
            m.mutate();
          }}
        >
          {t('Sign out')}
        </button>
      </div>
      <ErrorBox error={m.error} />
    </section>
  );
}
