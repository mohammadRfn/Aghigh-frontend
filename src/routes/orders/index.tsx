import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Orders } from '@/features/orders/ui/Orders';
export const Route = createFileRoute('/orders/')({
  beforeLoad: ({ location }) => {
    guard(['customer'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Orders />;
}
