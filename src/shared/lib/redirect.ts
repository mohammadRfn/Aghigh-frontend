export function relativeRedirect(raw: unknown, origin = location.origin) {
  if (
    typeof raw !== 'string' ||
    !raw.startsWith('/') ||
    raw.startsWith('//') ||
    Array.from(raw).some((c) => c.charCodeAt(0) < 32 || c === String.fromCharCode(92))
  )
    return '/';
  try {
    const u = new URL(raw, origin);
    return u.origin === origin ? u.pathname + u.search + u.hash : '/';
  } catch {
    return '/';
  }
}
