import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { login } from '@/features/auth';
import { api, ApiError, notice } from '@/shared/api/http';
import { env } from '@/shared/config/env';
import { useText } from '@/shared/i18n';
import { relativeRedirect } from '@/shared/lib/redirect';
import { ErrorBox, useLimit } from '@/shared/ui/feedback';
export type AuthMode =
  'login' | 'register' | 'forgot-password' | 'reset-password' | 'check-email' | 'verify-email';
export function Auth({ mode }: { mode: AuthMode }) {
  const t = useText();
  const wait = useLimit();
  const params = new URLSearchParams(location.search);
  const [sent, setSent] = useState(false);
  const [resend, setResend] = useState(false);
  const [cool, setCool] = useState(false);
  const names = {
    login: t('Sign in'),
    register: t('Create account'),
    'forgot-password': t('Recover password'),
    'reset-password': t('Set a new password'),
    'check-email': t('Check your inbox'),
    'verify-email': t('Verify email'),
  };
  const emailField = ['login', 'register', 'forgot-password', 'check-email'].includes(mode);
  const pw = ['login', 'register', 'reset-password'].includes(mode);
  const confirm = mode === 'register' || mode === 'reset-password';
  const schema = z
    .object({
      name: z.string(),
      email: z.string(),
      password: z.string(),
      confirmation: z.string(),
      link: z.string(),
    })
    .superRefine((v, c) => {
      const issue = (key: keyof typeof v, message: string) => {
        c.addIssue({ code: 'custom', path: [key], message });
      };
      if (emailField && !z.email().safeParse(v.email).success)
        issue('email', t('Enter a valid email'));
      if (mode === 'register' && (!v.name.trim() || v.name.length > 100))
        issue('name', t('Enter your name'));
      if (
        pw &&
        (!v.password ||
          (confirm &&
            (v.password.length < 12 ||
              (v.email && v.password.toLowerCase().includes(v.email.toLowerCase())))))
      )
        issue('password', t('Check the password requirements'));
      if (confirm && v.password !== v.confirmation)
        issue('confirmation', t('Passwords must match'));
      if (mode === 'verify-email') {
        try {
          const u = new URL(v.link);
          if (
            u.origin !== new URL(env.VITE_API_ORIGIN).origin ||
            u.username ||
            u.password ||
            !/^\/api\/v1\/auth\/email\/verify\/[\da-f-]{36}\/[\da-f]{40}$/i.test(u.pathname) ||
            !u.searchParams.has('signature') ||
            !u.searchParams.has('expires')
          )
            throw Error();
        } catch {
          issue('link', t('Paste the signed link from the API email'));
        }
      }
    });
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '', name: '', password: '', confirmation: '', link: '' },
  });
  const password = useWatch({ control: form.control, name: 'password' });
  const action = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      if (mode === 'login' && !resend) {
        await login(v.email, v.password);
        location.assign(relativeRedirect(params.get('redirect')));
        return;
      }
      if (mode === 'verify-email') {
        const u = new URL(v.link);
        await api(u.pathname.slice('/api/v1'.length) + u.search, notice);
        setSent(true);
        return;
      }
      if (mode === 'reset-password') {
        const id = z.uuid().parse(params.get('id'));
        const token = z
          .string()
          .regex(/^[a-f0-9]{64}$/i)
          .parse(params.get('token'));
        await api('/auth/reset-password', notice, {
          method: 'POST',
          body: { id, token, password: v.password, password_confirmation: v.confirmation },
        });
      } else {
        const path = resend || mode === 'check-email' ? 'email/resend' : mode;
        await api('/auth/' + path, notice, {
          method: 'POST',
          body:
            mode === 'register'
              ? {
                  name: v.name,
                  email: v.email,
                  password: v.password,
                  password_confirmation: v.confirmation,
                }
              : { email: v.email },
        });
      }
      if (mode === 'register') {
        location.assign('/check-email');
        return;
      }
      setSent(true);
      setCool(true);
      setTimeout(() => {
        setCool(false);
      }, 30000);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        for (const [key, msg] of Object.entries(error.errors)) {
          const field = key === 'password_confirmation' ? 'confirmation' : key;
          if (field in form.getValues())
            form.setError(field as keyof z.infer<typeof schema>, { message: msg.join(' ') });
        }
      }
    },
  });
  const field = (key: keyof z.infer<typeof schema>, label: string, type = 'text') => (
    <label>
      {label}
      <input
        type={type}
        {...form.register(key)}
        aria-invalid={!!form.formState.errors[key]}
        aria-describedby={key + '-error'}
        autoComplete={
          key === 'email'
            ? 'email'
            : key === 'password' && mode === 'login'
              ? 'current-password'
              : key === 'password' || key === 'confirmation'
                ? 'new-password'
                : key === 'name'
                  ? 'name'
                  : 'off'
        }
      />
      <small id={key + '-error'}>{form.formState.errors[key]?.message}</small>
    </label>
  );
  const status = mode === 'verify-email' ? params.get('status') : null;
  return (
    <section className="panel auth">
      <small>AGHIGH ID</small>
      <h1>{names[mode]}</h1>
      {status === 'success' || (sent && mode === 'verify-email') ? (
        <p role="status">{t('Your email is verified.')}</p>
      ) : (
        <>
          {status === 'invalid' && (
            <p role="alert">{t('This verification link is invalid or expired.')}</p>
          )}
          {mode === 'check-email' && (
            <p>
              {t(
                'Open the verification link in your email. To request another, enter your email below.',
              )}
            </p>
          )}
          <form
            onSubmit={(e) =>
              void form.handleSubmit((v) => {
                action.mutate(v);
              })(e)
            }
          >
            {mode === 'register' && field('name', t('Name'))}
            {emailField && field('email', t('Email'), 'email')}
            {pw && field('password', t('Password'), 'password')}
            {confirm && (
              <>
                <small>{t('Use at least 12 characters and omit your email.')}</small>
                <meter
                  min={0}
                  max={4}
                  value={
                    Number(password.length >= 12) +
                    Number(password.length >= 16) +
                    Number(/\p{N}/u.test(password) && /\p{L}/u.test(password)) +
                    Number(/[^\p{N}\p{L}]/u.test(password))
                  }
                  aria-label={t('Password strength')}
                />
                {field('confirmation', t('Confirm password'), 'password')}
              </>
            )}
            {mode === 'verify-email' && field('link', t('Verification link'), 'url')}
            <button className="primary" disabled={action.isPending || wait > 0 || cool}>
              {resend || mode === 'check-email' ? t('Resend email') : names[mode]}
            </button>
          </form>
        </>
      )}
      <ErrorBox error={action.error} />
      {action.error instanceof ApiError && action.error.slug === 'email-not-verified' && (
        <button
          onClick={() => {
            setResend(true);
          }}
        >
          {t('Request verification')}
        </button>
      )}
      {sent && mode !== 'verify-email' && (
        <p role="status">
          {mode === 'reset-password'
            ? t('Password updated. Sign in again.')
            : t('If action is needed, an email will arrive.')}
        </p>
      )}
      <div className="rail">
        {mode !== 'login' && (
          <Link to="/login" search={{ redirect: undefined }}>
            {names.login}
          </Link>
        )}
        {mode === 'login' && (
          <>
            <Link to="/forgot-password">{names['forgot-password']}</Link>
            <Link to="/register">{names.register}</Link>
          </>
        )}
        {status === 'invalid' && <Link to="/check-email">{t('Request a new link')}</Link>}
      </div>
    </section>
  );
}
