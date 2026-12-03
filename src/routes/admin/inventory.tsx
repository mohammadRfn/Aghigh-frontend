import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Inventory } from '@/features/admin/ui/Admin';
export const Route = createFileRoute('/admin/inventory')({
  beforeLoad: ({ location }) => {
    guard(['admin'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Inventory />;
}
