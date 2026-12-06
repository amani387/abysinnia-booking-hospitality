'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { Alert, LangPill } from '@/components/auth/authUi';
import { Icon } from '@/components/guest/ui';
import { api } from '@/lib/api-client';

export default function ForgotPasswordPage() {
  const t = useTranslations('auth.recovery');
  const { locale } = useParams<{ locale: string }>();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    // The answer is the same whether or not the account exists.
    await api.forgotPassword(email.trim(), locale).catch(() => undefined);
    setBusy(false);
    setSent(true);
  }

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
                <Icon name="mail" />
              </span>
              <div>
                <h2>{t('forgotTitle')}</h2>
                <p>{t('forgotLead')}</p>
              </div>
            </div>
            <form className="au-form" onSubmit={onSubmit}>
              <div className="au-field">
                <label htmlFor="fp-email">{t('email')}</label>
                <div className="au-input">
                  <input id="fp-email" type="email" required autoComplete="email" placeholder="selam@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
              <button type="submit" className="g-btn g-btn--lg au-submit" disabled={busy || !email}>
                {busy ? t('sending') : t('send')}
                {!busy && <Icon name="send" />}
              </button>
              {sent && (
                <Alert tone="info" icon="info">
                  {t('sent')}
                </Alert>
              )}
            </form>
          </section>
          <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: 'var(--g-muted)' }}>
            {t('remembered')}{' '}
            <Link href={`/${locale}/login`} className="au-link">
              {t('signIn')}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
