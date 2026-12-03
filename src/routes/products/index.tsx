import { createFileRoute } from '@tanstack/react-router';

import { filters } from '@/features/catalog';
import { Catalog } from '@/features/catalog/ui/Storefront';
export const Route = createFileRoute('/products/')({
  validateSearch: (v) => filters.parse(v),
  component: Screen,
});
function Screen() {
  return <Catalog params={Route.useSearch()} />;
}
