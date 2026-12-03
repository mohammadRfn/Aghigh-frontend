import { createFileRoute } from '@tanstack/react-router';

import { Catalog } from '@/features/catalog/ui/Storefront';
export const Route = createFileRoute('/')({ component: Screen });
function Screen() {
  return <Catalog home />;
}
