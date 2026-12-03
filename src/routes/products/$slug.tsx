import { createFileRoute } from '@tanstack/react-router';

import { ProductDetail } from '@/features/catalog/ui/Storefront';
export const Route = createFileRoute('/products/$slug')({ component: Screen });
function Screen() {
  return <ProductDetail slug={Route.useParams().slug} />;
}
