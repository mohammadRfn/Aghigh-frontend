# features/auth

Endpoints: /auth/register, /auth/email/resend, /auth/login, /auth/refresh, /auth/logout, /auth/forgot-password, /auth/reset-password, /me.
Owns the in-memory access token, single-flight refresh (tab + cross-tab with Web Locks and BroadcastChannel), role guards. Contract: 3.2.
