'use client';

import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import { OnboardingFrame } from '@/components/merchant/OnboardingFrame';
import { notifyMerchantChanged, useMerchantSession } from '@/hooks/useMerchantSession';
import { stampBoth } from '@/lib/guestFormat';

const REFRESH_MS = 20_000;
const SUPPORT_PHONE = '+251 11 550 0000';
const SUPPORT_EMAIL = 'merchants@abyssiniabooking.et';

const TRACK = [
  { key: 'account', icon: 'check', state: 'done' },
  { key: 'submitted', icon: 'check', state: 'done' },
  { key: 'review', icon: 'hourglass_top', state: 'now' },
  { key: 'property', icon: 'domain', state: 'next' },
  { key: 'listing', icon: 'fact_check', state: 'next' },
  { key: 'live', icon: 'rocket_launch', state: 'next' },
] as const;

/** Where a merchant waits while an admin reviews the application. Re-checks on its own. */
export default function MerchantPendingPage() {
  const t = useTranslations('merchant.onboard.status');
  const { locale } = useParams<{ locale: string }>();
  const { me } = useMerchantSession();
  const [checking, setChecking] = useState(false);
  const v = me?.merchantVerification;

  useEffect(() => {
    // Every session hook re-checks, including MerchantGate's, which moves the merchant on once decided.
    const timer = window.setInterval(notifyMerchantChanged, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  function checkNow() {
    setChecking(true);
    notifyMerchantChanged();
    window.setTimeout(() => setChecking(false), 900);
  }

  const history = [...(v?.history ?? [])].reverse();

  return (
    <OnboardingFrame
      subtitle={t('portal')}
      width="wide"
      footAlign="left"
      status={<span className="ob-live ob-hide-sm">{t('auto')}</span>}
    >
      <section className="ob-card ob-status">
        <div className="ob-status__top">
          <div>
            <div className="ob-status__ref">
              {t('ref')}
              <code>{v?.refId ?? '—'}</code>
              <span className="g-pill g-pill--held" style={{ height: 26, fontSize: 12, fontWeight: 500 }}>
                <Icon name="schedule" />
                {t('badge')}
              </span>
            </div>
            <h1>{t('title')}</h1>
            <p className="ob-status__eta">
              <Icon name="info" />
              {t('eta')}
            </p>
          </div>
          <button type="button" className="g-btn g-btn--ghost" onClick={checkNow} disabled={checking}>
            <Icon name="refresh" />
            {checking ? t('checking') : t('check')}
          </button>
        </div>
        <ol className="ob-track">
          {TRACK.map((step) => (
            <li key={step.key} className={step.state === 'done' ? 'is-done' : step.state === 'now' ? 'is-now' : ''}>
              <span>
                <Icon name={step.icon} />
              </span>
              <strong>{t(`track.${step.key}`)}</strong>
              <small>{t(`trackState.${step.state}`)}</small>
            </li>
          ))}
        </ol>
      </section>

      <div className="ob-cols">
        <section className="ob-panel">
          <div className="ob-panel__head">
            <h2>
              <Icon name="history" />
              {t('history')}
            </h2>
            <small>{t('zone')}</small>
          </div>
          <ol className="ob-hist">
            <li className="is-now">
              <i />
              <div className="ob-hist__now">
                <header>
                  <strong>{t('nowTitle')}</strong>
                  <span className="g-pill g-pill--held" style={{ height: 20, fontSize: 10.5 }}>
                    {t('nowBadge')}
                  </span>
                </header>
                <p>{t('nowBody')}</p>
              </div>
            </li>
            {history.map((event, i) => (
              <li key={`${event.at}-${i}`} className={event.action === 'rejected' ? 'is-bad' : ''}>
                <i>
                  <Icon name={event.action === 'rejected' ? 'close' : 'check'} />
                </i>
                <strong>
                  {t(`events.${event.action ?? 'submitted'}`, { name: event.by ?? me?.fullName ?? '' })}
                </strong>
                <span>{stampBoth(event.at, locale)}</span>
                {event.action === 'rejected' && event.note && <span style={{ marginTop: 2 }}>“{event.note}”</span>}
              </li>
            ))}
          </ol>
        </section>

        <aside>
          <section className="ob-panel">
            <h3>
              <Icon name="verified_user" />
              {t('nextTitle')}
            </h3>
            <p>{t('nextBody')}</p>
          </section>
          <section className="ob-panel ob-panel--tint">
            <h3>
              <Icon name="support_agent" />
              {t('support')}
            </h3>
            <p style={{ color: 'var(--g-text)', fontSize: 13.5, lineHeight: '21px' }}>
              {t('supportBody')}{' '}
              <a className="ob-link" href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`}>
                {SUPPORT_PHONE}
              </a>{' '}
              {t('or')}{' '}
              <a className="ob-link" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(v?.refId ?? '')}`}>
                {SUPPORT_EMAIL}
              </a>
            </p>
            <div className="ob-panel__btns">
              <a className="g-btn" href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`}>
                <Icon name="call" />
                {t('call')}
              </a>
              <a className="g-btn g-btn--ghost" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(v?.refId ?? '')}`}>
                <Icon name="mail" />
                {t('email')}
              </a>
            </div>
          </section>
        </aside>
      </div>
    </OnboardingFrame>
  );
}
