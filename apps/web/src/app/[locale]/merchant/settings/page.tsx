'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';

type SettingsTab = 'profile' | 'business' | 'notifications' | 'security';

export default function MerchantSettingsPage() {
  const t = useTranslations('merchant.settings');
  const [tab, setTab] = useState<SettingsTab>('profile');

  return (
    <MerchantLayout title={t('title')} breadcrumb={t('breadcrumb')}>
      <div className="section-head">
        <p className="text-muted">{t('subtitle')}</p>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="btn btn--ghost btn--sm">
            {t('discard')}
          </button>
          <button type="button" className="btn btn--sm">
            {t('save')}
          </button>
        </div>
      </div>

      <div className="merchant-settings-layout mt-2">
        <nav className="merchant-settings-nav">
          {(['profile', 'business', 'notifications', 'security'] as SettingsTab[]).map((key) => (
            <button key={key} type="button" className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>
              {t(`tabs.${key}`)}
            </button>
          ))}
        </nav>

        <div className="merchant-settings-content">
          <section className="card">
            <div className="section-head">
              <h2>{t('verification')}</h2>
              <span className="badge badge--live">{t('verified')}</span>
            </div>
            <div className="field">
              <label>{t('legalName')}</label>
              <input className="input" defaultValue="Selam Trading PLC" readOnly />
            </div>
            <div className="field mt-1">
              <label>{t('tin')}</label>
              <input className="input" defaultValue="0012345678" readOnly />
            </div>
          </section>

          <section className="card mt-2">
            <h2>{t('notifications')}</h2>
            {(['newBooking', 'cancellation', 'dailyReport'] as const).map((key) => (
              <div key={key} className="merchant-toggle-row">
                <div>
                  <p>{t(`notify.${key}`)}</p>
                  <p className="text-muted" style={{ fontSize: '0.82rem' }}>
                    {t(`notify.${key}Hint`)}
                  </p>
                </div>
                <span className={`merchant-toggle${key !== 'dailyReport' ? ' merchant-toggle--on' : ''}`} aria-hidden />
              </div>
            ))}
          </section>

          <div className="merchant-doc-grid mt-2">
            <div className="card">
              <p className="section-label">{t('tinCert')}</p>
              <p>SELAM_TIN_2023_CERT.pdf</p>
            </div>
            <div className="card">
              <p className="section-label">{t('tradeLicense')}</p>
              <p>SELAM_LICENSE_EXP2025.pdf</p>
            </div>
          </div>
        </div>
      </div>
    </MerchantLayout>
  );
}
