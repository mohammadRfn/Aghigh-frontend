import { redirect } from '@tanstack/react-router';

import { type Person, useSession } from '@/features/auth';
export function guard(roles: Person['role'][], href: string) {
  const user = useSession.getState().user;
  if (!user) return redirect({ throw: true, to: '/login', search: { redirect: href } });
  if (!roles.includes(user.role)) redirect({ throw: true, to: '/403' });
}
