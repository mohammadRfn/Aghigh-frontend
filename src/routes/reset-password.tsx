import { createFileRoute } from '@tanstack/react-router';

import { Auth } from '@/features/auth/ui/Auth';
export const Route = createFileRoute('/reset-password')({ component: Screen });
function Screen() {
  return <Auth mode="reset-password" />;
}
