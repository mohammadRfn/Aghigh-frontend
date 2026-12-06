import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { OrderDetail } from '@/features/orders/ui/Orders';
export const Route = createFileRoute('/orders/$id')({
  beforeLoad: ({ location }) => {
    guard(['customer'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <OrderDetail id={Route.useParams().id} />;
}
