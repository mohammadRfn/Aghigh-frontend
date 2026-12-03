import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Editor } from '@/features/admin/ui/Admin';
export const Route = createFileRoute('/admin/products/new')({
  beforeLoad: ({ location }) => {
    guard(['admin'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Editor />;
}
