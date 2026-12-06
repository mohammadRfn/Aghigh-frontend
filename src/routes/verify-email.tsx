import { createFileRoute } from '@tanstack/react-router';

import { Auth } from '@/features/auth/ui/Auth';
export const Route = createFileRoute('/verify-email')({ component: Screen });
function Screen() {
  return <Auth mode="verify-email" />;
}
