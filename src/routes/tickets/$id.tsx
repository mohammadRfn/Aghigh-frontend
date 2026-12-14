import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { TicketDetail } from '@/features/tickets';
export const Route = createFileRoute('/tickets/$id')({
  beforeLoad: ({ location }) => {
    guard(['customer', 'admin', 'support_agent'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <TicketDetail id={Route.useParams().id} />;
}
