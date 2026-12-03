import { createFileRoute } from '@tanstack/react-router';

import { Auth } from '@/features/auth/ui/Auth';
import { relativeRedirect } from '@/shared/lib/redirect';
export const Route = createFileRoute('/login')({
  validateSearch: (s: Record<string, unknown>) => ({
    redirect: typeof s.redirect === 'string' ? relativeRedirect(s.redirect) : undefined,
  }),
  component: Screen,
});
function Screen() {
  return <Auth mode="login" />;
}
