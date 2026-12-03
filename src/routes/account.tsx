import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Account } from '@/features/account/ui/Account';
export const Route = createFileRoute('/account')({
  beforeLoad: ({ location }) => {
    guard(['customer', 'support_agent', 'admin'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Account />;
}
