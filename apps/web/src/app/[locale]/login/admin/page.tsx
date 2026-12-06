'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, Suspense, useState } from 'react';
import { Alert, CodeInput, PasswordInput, mmss, useCountdown } from '@/components/auth/authUi';
import { Icon } from '@/components/guest/ui';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';
import { ApiError, api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

type Problem = 'invalid' | 'notAdmin' | 'suspended' | 'expired' | { locked: number } | { message: string };

function AdminSignIn() {
  const t = useTranslations('auth.admin');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const { onLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const lockLeft = useCountdown(problem && typeof problem === 'object' && 'locked' in problem ? problem.locked : null);

  const next = params.get('next');
  const done = (accessToken: string) => {
    onLogin(accessToken, email.trim());
    notifyMerchantChanged();
    router.push(next && next.startsWith(`/${locale}/admin`) ? next : `/${locale}/admin`);
  };

  function fail(err: unknown) {
    if (!(err instanceof ApiError)) return setProblem({ message: err instanceof Error ? err.message : t('failed') });
    if (err.code === 'INVALID_CREDENTIALS' || err.code === 'MFA_INVALID') setProblem('invalid');
    else if (err.code === 'NOT_ADMIN') setProblem('notAdmin');
    else if (err.code === 'ACCOUNT_SUSPENDED') setProblem('suspended');
    else if (err.code === 'MFA_EXPIRED') {
      setChallenge(null);
      setCode('');
      setProblem('expired');
    } else if (err.code === 'ACCOUNT_LOCKED') setProblem({ locked: Date.parse(String(err.details.lockedUntil)) || Date.now() + 900_000 });
    else setProblem({ message: err.message });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    setBusy(true);
    try {
      if (challenge) {
        const tokens = await api.verifyMfa(challenge, code);
        if (tokens.accessToken) done(tokens.accessToken);
        return;
      }
      const result = await api.login(email.trim(), password, { portal: 'admin' });
      if (result.mfaRequired && result.challengeId) {
        setChallenge(result.challengeId);
        return;
      }
      if (result.accessToken) done(result.accessToken);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="g-app au-page" style={{ background: '#f8efea' }}>
      <main className="au-center">
        <span className="au-center__brand au-center__brand--caps">Abyssinia Booking</span>
        <div className="au-card au-card--narrow" style={{ maxWidth: 380 }}>
          <span className="au-badge au-badge--square">
            <Icon name="shield" />
          </span>
          <h1>{t('title')}</h1>
          <p className="au-lead">{t('invitedOnly')}</p>

          <form className="au-form" onSubmit={onSubmit} style={{ marginTop: 28 }}>
            <p className="au-step">{t('step1')}</p>
            <div className="au-field">
              <label htmlFor="ad-email">{t('email')}</label>
              <div className="au-input">
                <input
                  id="ad-email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="name@abyssiniabooking.com"
                  value={email}
                  disabled={!!challenge}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="au-field">
              <label htmlFor="ad-password">{t('password')}</label>
              <PasswordInput id="ad-password" label={t('password')} value={password} onChange={setPassword} autoComplete="current-password" />
            </div>
            <div className="au-sep" />
            <p className="au-step" style={{ opacity: challenge ? 1 : 0.6 }}>
              {t('step2')}
              <small>{t('totp')}</small>
            </p>
            <fieldset disabled={!challenge} style={{ border: 0, margin: 0, padding: 0, opacity: challenge ? 1 : 0.6 }}>
              <CodeInput value={code} onChange={setCode} label={t('codeLabel')} small autoFocus={!!challenge} bad={problem === 'invalid' && !!challenge} />
            </fieldset>
            <p className="au-help" style={{ fontWeight: 400, fontSize: 13 }}>
              {challenge ? t('codeHelp') : t('codeLater')}
            </p>
            <button
              type="submit"
              className="g-btn g-btn--lg au-submit"
              disabled={busy || lockLeft > 0 || !email || !password || (!!challenge && code.length !== 6)}
            >
              {busy ? t('checking') : challenge ? t('verify') : t('continue')}
            </button>
          </form>
        </div>

        <div style={{ width: 'min(380px, 100%)', marginTop: 20, display: 'grid', gap: 10 }}>
          {problem === 'invalid' && (
            <Alert tone="error" icon="error" title={t('invalidTitle')}>
              {t('invalid')}
            </Alert>
          )}
          {problem === 'notAdmin' && (
            <Alert tone="info" icon="gpp_maybe" title={t('notAdminTitle')}>
              {t('notAdmin')}
            </Alert>
          )}
          {problem === 'suspended' && (
            <Alert tone="error" icon="block" title={t('suspendedTitle')}>
              {t('suspended')}
            </Alert>
          )}
          {problem === 'expired' && (
            <Alert tone="warn" icon="timer_off" title={t('expiredTitle')}>
              {t('expired')}
            </Alert>
          )}
          {problem && typeof problem === 'object' && 'locked' in problem && (
            <Alert tone="error" icon="lock_clock" title={t('lockedTitle')}>
              {t('locked', { time: mmss(lockLeft) })}
            </Alert>
          )}
          {problem && typeof problem === 'object' && 'message' in problem && (
            <Alert tone="error" icon="error">
              {problem.message}
            </Alert>
          )}
        </div>
      </main>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="g-app au-page" />}>
      <AdminSignIn />
    </Suspense>
  );
}
