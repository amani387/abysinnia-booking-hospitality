'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { Alert, Brand, PasswordInput, continueHref, mmss, useCountdown } from '@/components/auth/authUi';
import { Icon } from '@/components/guest/ui';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';
import { ApiError, api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

type Role = 'guest' | 'merchant';
type Problem =
  | { kind: 'invalid'; attemptsLeft?: number }
  | { kind: 'unverified'; email?: string }
  | { kind: 'locked'; until: number }
  | { kind: 'suspended' }
  | { kind: 'other'; message: string };

function SignIn() {
  const t = useTranslations('auth.signIn');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const { onLogin } = useAuth();
  const next = params.get('next');
  const reason = params.get('reason');

  const [role, setRole] = useState<Role>('guest');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const lockLeft = useCountdown(problem?.kind === 'locked' ? problem.until : null);

  useEffect(() => {
    const portal = params.get('portal');
    if (portal === 'admin') router.replace(`/${locale}/login/admin${next ? `?next=${encodeURIComponent(next)}` : ''}`);
    else if (portal === 'merchant') setRole('merchant');
  }, [params, locale, next, router]);

  useEffect(() => {
    if (problem?.kind === 'locked' && lockLeft === 0) setProblem(null);
  }, [problem, lockLeft]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setBusy(true);
    try {
      const result = await api.login(email.trim(), password, { portal: role, remember });
      if (!result.accessToken) throw new Error(t('failed'));
      onLogin(result.accessToken, email.trim());
      notifyMerchantChanged();
      const me = await api.getMe(result.accessToken);
      const target = `${continueHref(locale, next)}${role === 'merchant' ? `${next ? '&' : '?'}as=merchant` : ''}`;
      if (role === 'guest' && me.role === 'merchant') {
        // Not an error: a merchant used the Guest tab. Say so, then take them to their portal.
        setRedirecting(true);
        window.setTimeout(() => router.push(continueHref(locale)), 1400);
        return;
      }
      router.push(target);
    } catch (err) {
      if (err instanceof ApiError) {
        const d = err.details;
        if (err.code === 'INVALID_CREDENTIALS') setProblem({ kind: 'invalid', attemptsLeft: d.attemptsLeft as number | undefined });
        else if (err.code === 'EMAIL_NOT_VERIFIED') setProblem({ kind: 'unverified', email: d.email as string | undefined });
        else if (err.code === 'ACCOUNT_LOCKED') setProblem({ kind: 'locked', until: Date.parse(String(d.lockedUntil)) || Date.now() + 15 * 60_000 });
        else if (err.code === 'ACCOUNT_SUSPENDED') setProblem({ kind: 'suspended' });
        else setProblem({ kind: 'other', message: err.status === 429 ? t('rateLimited') : err.message });
      } else {
        setProblem({ kind: 'other', message: err instanceof Error ? err.message : t('failed') });
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    const address = email.trim();
    await api.resendVerification(address).catch(() => undefined);
    router.push(`/${locale}/verify-email?email=${encodeURIComponent(address)}${next ? `&next=${encodeURIComponent(next)}` : ''}`);
  }

  return (
    <div className="g-app au-page">
      <div className="au-split">
        <aside className="au-photo">
          <img src="/brand/signin.jpg" alt="" />
          <Brand light />
          <div>
            <blockquote className="au-quote">
              <p>{t('quote')}</p>
              <footer>{t('quoteBy')}</footer>
            </blockquote>
            <ul className="au-points">
              <li>
                <Icon name="verified_user" />
                {t('point1')}
              </li>
              <li>
                <Icon name="map" />
                {t('point2')}
              </li>
              <li>
                <Icon name="payments" />
                {t('point3')}
              </li>
            </ul>
          </div>
        </aside>

        <div className="au-side">
          <div className="au-card">
            <div className="au-head">
              <h1>{t('title')}</h1>
              <p>{t('subtitle')}</p>
            </div>

            {reason === 'expired' && !problem && (
              <Alert tone="info" icon="shield_lock" title={t('expiredTitle')}>
                {t('expiredBody')}
              </Alert>
            )}

            <div>
              <div className="au-roles" role="tablist" aria-label={t('roleLabel')}>
                {(['guest', 'merchant'] as const).map((r) => (
                  <button key={r} type="button" role="tab" aria-selected={role === r} onClick={() => setRole(r)}>
                    {t(r)}
                  </button>
                ))}
              </div>
              <p className="au-hint">
                <Icon name={role === 'merchant' ? 'storefront' : 'event_available'} />
                <span>{t(role === 'merchant' ? 'merchantHint' : 'guestHint')}</span>
              </p>
            </div>

            {redirecting && (
              <Alert tone="warn" icon="swap_horiz" title={t('roleRedirectTitle')}>
                {t('roleRedirect')}
              </Alert>
            )}
            {problem?.kind === 'invalid' && (
              <Alert tone="error" icon="error" title={t('invalidTitle')}>
                {problem.attemptsLeft !== undefined && problem.attemptsLeft <= 2
                  ? t('invalidLeft', { count: problem.attemptsLeft })
                  : t('invalid')}
              </Alert>
            )}
            {problem?.kind === 'unverified' && (
              <Alert tone="warn" icon="mark_email_unread" title={t('unverifiedTitle')}>
                {t('unverified')}{' '}
                <button type="button" onClick={() => void resend()}>
                  {t('resend')}
                </button>
              </Alert>
            )}
            {problem?.kind === 'locked' && (
              <Alert tone="error" icon="lock_clock" title={t('lockedTitle')}>
                {t.rich('locked', { time: mmss(lockLeft), b: (c) => <b>{c}</b> })}
              </Alert>
            )}
            {problem?.kind === 'suspended' && (
              <Alert tone="error" icon="block" title={t('suspendedTitle')}>
                {t('suspended')} <a href="mailto:support@abyssiniabooking.com">{t('contactSupport')}</a>.
              </Alert>
            )}
            {problem?.kind === 'other' && (
              <Alert tone="error" icon="error">
                {problem.message}
              </Alert>
            )}

            <form className="au-form" onSubmit={onSubmit} noValidate={false}>
              <div className="au-field">
                <label htmlFor="si-email">{t('email')}</label>
                <div className={`au-input${problem?.kind === 'invalid' ? ' is-bad' : ''}`}>
                  <input
                    id="si-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="selam@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="au-field">
                <label htmlFor="si-password">{t('password')}</label>
                <PasswordInput
                  id="si-password"
                  label={t('password')}
                  value={password}
                  onChange={setPassword}
                  placeholder={t('passwordPlaceholder')}
                  autoComplete="current-password"
                  bad={problem?.kind === 'invalid'}
                />
              </div>
              <div className="au-row">
                <label className="au-check">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                  {t('remember')}
                </label>
                <Link href={`/${locale}/forgot-password`} className="au-link">
                  {t('forgot')}
                </Link>
              </div>
              <button
                type="submit"
                className="g-btn g-btn--lg au-submit"
                disabled={busy || redirecting || problem?.kind === 'locked' || !email || !password}
              >
                {busy ? t('signingIn') : t('submit', { role })}
              </button>
            </form>

            <div className="au-foot">
              <span>
                {t('newHere')} <Link href={`/${locale}/register${role === 'merchant' ? '?portal=merchant' : ''}`}>{t('create')}</Link>
              </span>
              <span aria-hidden>·</span>
              <Link href={`/${locale}/register?portal=merchant`} className="is-dark">
                {t('listProperty')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="g-app au-page" />}>
      <SignIn />
    </Suspense>
  );
}
