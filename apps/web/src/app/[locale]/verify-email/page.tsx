'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { Alert, CodeInput, continueHref, mmss, useCountdown } from '@/components/auth/authUi';
import { Icon } from '@/components/guest/ui';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';
import { ApiError, api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

const mask = (email: string) => {
  const [name = '', domain = ''] = email.split('@');
  return `${name.slice(0, Math.min(3, Math.max(1, name.length - 1)))}***@${domain}`;
};

function VerifyEmail() {
  const t = useTranslations('auth.verify');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const { onLogin } = useAuth();
  const email = params.get('email') ?? '';
  const next = params.get('next');

  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'wrong' | 'expired' | 'done'>('idle');
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(() => Date.now() + 45_000);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const resendLeft = useCountdown(resendAt);

  useEffect(() => {
    setDevCode(sessionStorage.getItem('ab.devCode'));
  }, []);

  async function verify(value = code) {
    if (value.length !== 6 || !email) return;
    setState('busy');
    try {
      const tokens = await api.verifyEmail(email, value);
      sessionStorage.removeItem('ab.devCode');
      if (tokens.accessToken) onLogin(tokens.accessToken, email);
      notifyMerchantChanged();
      setState('done');
      window.setTimeout(() => router.push(continueHref(locale, next)), 1200);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CODE_EXPIRED') setState('expired');
      else {
        setState('wrong');
        setAttemptsLeft(err instanceof ApiError && typeof err.details.attemptsLeft === 'number' ? err.details.attemptsLeft : null);
      }
    }
  }

  async function resend() {
    setNotice('');
    try {
      const sent = await api.resendVerification(email);
      if (sent.devCode) {
        sessionStorage.setItem('ab.devCode', sent.devCode);
        setDevCode(sent.devCode);
      }
      setResendAt(Date.now() + (sent.resendAfter ?? 45) * 1000);
      setCode('');
      setState('idle');
      setNotice(t('sent'));
    } catch {
      setNotice(t('sendFailed'));
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void verify();
  }

  return (
    <div className="g-app au-page">
      <main className="au-center">
        <Link href={`/${locale}`} className="au-center__brand">
          Abyssinia Booking
        </Link>
        <div className="au-card au-card--narrow">
          {state === 'done' ? (
            <>
              <span className="au-badge" style={{ background: '#c9f5d4', color: '#0d6b33' }}>
                <Icon name="check_circle" />
              </span>
              <h1>{t('doneTitle')}</h1>
              <p className="au-lead">{t('done')}</p>
            </>
          ) : (
            <>
              <span className="au-badge">
                <Icon name="mail" />
              </span>
              <h1>{t('title')}</h1>
              <p className="au-lead">{t.rich('lead', { email: mask(email), b: (c) => <b>{c}</b> })}</p>

              <form onSubmit={onSubmit} style={{ marginTop: 24, display: 'grid', gap: 16 }}>
                <CodeInput
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (state === 'wrong') setState('idle');
                    if (v.length === 6) void verify(v);
                  }}
                  bad={state === 'wrong'}
                  label={t('codeLabel')}
                  autoFocus
                />
                {state === 'wrong' && (
                  <p className="au-err">
                    <Icon name="error" />
                    {attemptsLeft !== null && attemptsLeft <= 2 ? t('wrongLeft', { count: attemptsLeft }) : t('wrong')}
                  </p>
                )}
                {state === 'expired' && (
                  <Alert tone="warn" icon="schedule" title={t('expiredTitle')}>
                    <button type="button" onClick={() => void resend()}>
                      {t('resendNew')}
                    </button>
                  </Alert>
                )}
                {devCode && (
                  <Alert tone="info" icon="developer_mode" title={t('devTitle')}>
                    {t('dev', { code: devCode })}
                  </Alert>
                )}
                {notice && <p className="au-help" style={{ fontWeight: 500 }}>{notice}</p>}
                <button type="submit" className="g-btn g-btn--lg au-submit" disabled={code.length !== 6 || state === 'busy' || !email}>
                  {state === 'busy' ? t('checking') : t('verify')}
                </button>
              </form>
              <div className="au-resend" style={{ marginTop: 24 }}>
                {resendLeft > 0 ? (
                  <span>{t.rich('resendIn', { time: mmss(resendLeft), b: (c) => <b>{c}</b> })}</span>
                ) : (
                  <button type="button" onClick={() => void resend()}>
                    {t('resend')}
                  </button>
                )}
                <Link href={`/${locale}/register`} className="au-link">
                  {t('change')}
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="g-app au-page" />}>
      <VerifyEmail />
    </Suspense>
  );
}
