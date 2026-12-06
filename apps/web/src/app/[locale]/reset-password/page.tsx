'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, Suspense, useState } from 'react';
import { Alert, LangPill, PasswordInput, PasswordStrength, passwordOk } from '@/components/auth/authUi';
import { Icon } from '@/components/guest/ui';
import { ApiError, api } from '@/lib/api-client';

function ResetPassword() {
  const t = useTranslations('auth.recovery');
  const { locale } = useParams<{ locale: string }>();
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<'mismatch' | 'weak' | 'invalid' | string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!passwordOk(password)) return setError('weak');
    if (password !== confirm) return setError('mismatch');
    setError(null);
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'RESET_INVALID' ? 'invalid' : err instanceof Error ? err.message : 'invalid');
    } finally {
      setBusy(false);
    }
  }

  const message =
    error === 'weak' ? t('weak') : error === 'mismatch' ? t('mismatch') : error === 'invalid' ? t('invalid') : error;

  return (
    <div className="g-app au-page">
      <header className="au-topbar">
        <div className="au-topbar__left">
          <Link href={`/${locale}/login`} aria-label={t('back')}>
            <Icon name="arrow_back" />
          </Link>
          <strong style={{ fontSize: 19 }}>Abyssinia Booking</strong>
        </div>
        <LangPill />
      </header>
      <main className="au-center" style={{ minHeight: 'auto', paddingTop: 24, alignContent: 'start' }}>
        <div className="au-stack">
          <div className="au-stack__title">
            <h1>{t('title')}</h1>
            <p>{t('lead')}</p>
          </div>
          <section className="au-panel">
            <div className="au-panel__head">
              <span className="au-panel__icon">
                <Icon name="lock_reset" />
              </span>
              <div>
                <h2>{t('resetTitle')}</h2>
                <p>{t('resetLead')}</p>
              </div>
            </div>
            {!token ? (
              <Alert tone="error" icon="link_off" title={t('invalidTitle')}>
                {t('invalid')} <Link href={`/${locale}/forgot-password`}>{t('requestNew')}</Link>
              </Alert>
            ) : done ? (
              <div className="au-alert au-alert--ok" role="status" style={{ alignItems: 'center' }}>
                <Icon name="check_circle" />
                <div style={{ flex: 1 }}>
                  <strong>{t('updated')}</strong>
                </div>
                <Link href={`/${locale}/login`}>{t('signIn')}</Link>
              </div>
            ) : (
              <form className="au-form" onSubmit={onSubmit}>
                <div className="au-field">
                  <label htmlFor="rp-new">{t('newPassword')}</label>
                  <PasswordInput id="rp-new" label={t('newPassword')} value={password} onChange={setPassword} autoComplete="new-password" bad={error === 'weak'} />
                  <PasswordStrength value={password} bars={4} />
                </div>
                <div className="au-field">
                  <label htmlFor="rp-confirm">{t('confirm')}</label>
                  <PasswordInput id="rp-confirm" label={t('confirm')} value={confirm} onChange={setConfirm} autoComplete="new-password" bad={error === 'mismatch'} />
                </div>
                {message && (
                  <Alert tone="error" icon="error">
                    {message}
                    {error === 'invalid' && (
                      <>
                        {' '}
                        <Link href={`/${locale}/forgot-password`}>{t('requestNew')}</Link>
                      </>
                    )}
                  </Alert>
                )}
                <button type="submit" className="g-btn g-btn--lg au-submit" disabled={busy || !password || !confirm}>
                  {busy ? t('updating') : t('update')}
                  {!busy && <Icon name="check" />}
                </button>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="g-app au-page" />}>
      <ResetPassword />
    </Suspense>
  );
}
