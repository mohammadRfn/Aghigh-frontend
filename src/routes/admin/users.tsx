import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { AdminList } from '@/features/admin/ui/Admin';
export const Route = createFileRoute('/admin/users')({
  beforeLoad: ({ location }) => {
    guard(['admin'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <AdminList users />;
}
