import { createFileRoute } from '@tanstack/react-router';

import { Bag } from '@/features/cart/ui/Bag';
export const Route = createFileRoute('/cart')({ component: Screen });
function Screen() {
  return <Bag />;
}
