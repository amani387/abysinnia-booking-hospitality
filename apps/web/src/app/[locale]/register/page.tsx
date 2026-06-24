'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

type RoleTab = 'guest' | 'merchant';

export default function RegisterPage() {
  const t = useTranslations('common');
  const ta = useTranslations('auth');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const { onLogin } = useAuth();
  const [role, setRole] = useState<RoleTab>('guest');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (role === 'merchant') {
      setError(ta('merchantComingSoon'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.register({ email, password, fullName, role: 'guest' });
      const tokens = await api.login(email, password);
      if (!tokens.accessToken) throw new Error('Registration failed');
      onLogin(tokens.accessToken, email);
      router.push(`/${locale}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <SiteHeader />
      <main className="auth-page">
        <div className="card auth-card">
          <h1>{ta('createAccount')}</h1>
          <p>{ta('registerSubtitle')}</p>

          <div className="role-toggle" role="group" aria-label="Account type">
            <button type="button" className={role === 'guest' ? 'is-active' : ''} onClick={() => setRole('guest')}>
              {ta('guest')}
            </button>
            <button type="button" className={role === 'merchant' ? 'is-active' : ''} onClick={() => setRole('merchant')}>
              {ta('merchant')}
            </button>
          </div>

          <div className="auth-tabs">
            <button type="button" onClick={() => router.push(`/${locale}/login`)}>
              {t('login')}
            </button>
            <button type="button" className="is-active">
              {t('register')}
            </button>
          </div>

          <form onSubmit={onSubmit} className="auth-form">
            <div className="field">
              <label htmlFor="fullName">{ta('fullName')}</label>
              <input
                id="fullName"
                className="input"
                placeholder={ta('fullNamePlaceholder')}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
              />
            </div>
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
            </div>
            {error && <div className="alert alert--error">{error}</div>}
            <button type="submit" className="btn btn--block" disabled={loading}>
              {loading ? t('loading') : t('register')}
            </button>
          </form>

          <p className="mt-2 text-muted" style={{ fontSize: '0.9rem', textAlign: 'center' }}>
            {ta('hasAccount')}{' '}
            <Link href={`/${locale}/login`}>{t('login')}</Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
