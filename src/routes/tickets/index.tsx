import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Tickets } from '@/features/tickets';
export const Route = createFileRoute('/tickets/')({
  beforeLoad: ({ location }) => {
    guard(['customer', 'admin'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Tickets />;
}
