import { createFileRoute } from '@tanstack/react-router';

import { guard } from '@/app/guards';
import { Support } from '@/features/support/ui/Support';
export const Route = createFileRoute('/support')({
  beforeLoad: ({ location }) => {
    guard(['support_agent'], location.href);
  },
  component: Screen,
});
function Screen() {
  return <Support />;
}
