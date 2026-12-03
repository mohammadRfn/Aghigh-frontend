import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Categories } from '@/features/admin/ui/Admin';
export const Route = createFileRoute('/admin/categories')({
  beforeLoad: ({ location }) => {
    guard(['admin'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Categories />;
}
