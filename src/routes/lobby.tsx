import { createFileRoute } from '@tanstack/react-router';

import { Lobby } from '@/features/lobby';
export const Route = createFileRoute('/lobby')({
  component: Screen,
});
function Screen() {
  return <Lobby />;
}
