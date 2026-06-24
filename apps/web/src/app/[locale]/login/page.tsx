'use client';

import { Suspense, FormEvent, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';

type AuthTab = 'login' | 'register';
type RoleTab = 'guest' | 'merchant';

function LoginForm() {
  const t = useTranslations('common');
  const ta = useTranslations('auth');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const portal = searchParams.get('portal');
  const { onLogin } = useAuth();
  const [authTab, setAuthTab] = useState<AuthTab>('login');
  const [role, setRole] = useState<RoleTab>('guest');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (portal === 'merchant' || portal === 'admin') setRole('merchant');
  }, [portal]);

  async function routeAfterLogin(token: string) {
    const me = await api.getMe(token);
    notifyMerchantChanged();

    if (portal === 'admin' || me.role === 'admin') {
      if (me.role !== 'admin') {
        throw new Error('This account does not have admin access.');
      }
      router.push(`/${locale}/admin/verifications`);
      return;
    }

    if (role === 'merchant' || me.role === 'merchant') {
      const status = me.merchantVerification?.status ?? 'none';
      if (status === 'approved') router.push(`/${locale}/merchant`);
      else if (status === 'pending') router.push(`/${locale}/merchant/pending`);
      else router.push(`/${locale}/merchant/apply`);
      return;
    }

    router.push(`/${locale}`);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const tokens = await api.login(email, password);
      if (!tokens.accessToken) throw new Error('Login failed');
      onLogin(tokens.accessToken, email);
      await routeAfterLogin(tokens.accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card auth-card">
      <h1>{ta('welcomeBack')}</h1>
      <p>{portal === 'admin' ? ta('adminSubtitle') : ta('loginSubtitle')}</p>

      {portal !== 'admin' && (
        <div className="role-toggle" role="group" aria-label="Account type">
          <button type="button" className={role === 'guest' ? 'is-active' : ''} onClick={() => setRole('guest')}>
            {ta('guest')}
          </button>
          <button type="button" className={role === 'merchant' ? 'is-active' : ''} onClick={() => setRole('merchant')}>
            {ta('merchant')}
          </button>
        </div>
      )}

      <div className="auth-tabs">
        <button type="button" className={authTab === 'login' ? 'is-active' : ''} onClick={() => setAuthTab('login')}>
          {t('login')}
        </button>
        <button
          type="button"
          className={authTab === 'register' ? 'is-active' : ''}
          onClick={() => router.push(`/${locale}/register`)}
        >
          {t('register')}
        </button>
      </div>

      {role === 'merchant' && portal !== 'admin' && (
        <p className="text-muted mb-2" style={{ fontSize: '0.88rem', textAlign: 'center' }}>
          {ta('newPartner')}{' '}
          <Link href={`/${locale}/merchant/apply`}>{ta('applyLink')}</Link>
        </p>
      )}

      <form onSubmit={onSubmit} className="auth-form">
        <div className="field">
          <label htmlFor="email">{ta('email')}</label>
          <div className="input-wrap">
            <span className="input-wrap__icon" aria-hidden>
              ✉
            </span>
            <input
              id="email"
              className="input"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="password">{ta('password')}</label>
          <div className="input-wrap">
            <span className="input-wrap__icon" aria-hidden>
              🔒
            </span>
            <input
              id="password"
              className="input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
        </div>
        {error && <div className="alert alert--error">{error}</div>}
        <button type="submit" className="btn btn--block" disabled={loading}>
          {loading
            ? t('loading')
            : portal === 'admin'
              ? ta('signInAdmin')
              : ta('signInAs', { role: role === 'guest' ? ta('guest') : ta('merchant') })}
        </button>
      </form>

      <div className="auth-divider">{ta('orContinueWith')}</div>

      <div className="oauth-row">
        <button type="button" className="btn btn--secondary btn--block" disabled>
          Telebirr
        </button>
        <button type="button" className="btn btn--secondary btn--block" disabled>
          CBE Birr
        </button>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="page">
      <SiteHeader />
      <main className="auth-page">
        <Suspense fallback={<div className="skeleton" style={{ width: 440, height: 480, borderRadius: 'var(--radius-lg)' }} />}>
          <LoginForm />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
