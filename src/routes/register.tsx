import { createFileRoute } from '@tanstack/react-router';

import { Auth } from '@/features/auth/ui/Auth';
export const Route = createFileRoute('/register')({ component: Screen });
function Screen() {
  return <Auth mode="register" />;
}
