import { createFileRoute } from '@tanstack/react-router';

import { Auth } from '@/features/auth/ui/Auth';
export const Route = createFileRoute('/forgot-password')({ component: Screen });
function Screen() {
  return <Auth mode="forgot-password" />;
}
