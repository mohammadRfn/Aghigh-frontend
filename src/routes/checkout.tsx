import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Bag } from '@/features/cart/ui/Bag';
export const Route = createFileRoute('/checkout')({
  beforeLoad: ({ location }) => {
    guard(['customer'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Bag checkout />;
}
