'use client';

import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { MerchantOnboardingLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';

const STEPS = ['businessInfo', 'verification', 'payout', 'preview'] as const;

export default function MerchantApplyPage() {
  const t = useTranslations('merchant.apply');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [category, setCategory] = useState<'hotel' | 'apartment' | 'guesthouse' | 'restaurant'>('hotel');
  const [rooms, setRooms] = useState('25');
  const [subcity, setSubcity] = useState('Bole');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }

    const token = getToken();
    if (!token) {
      router.push(`/${locale}/login?portal=merchant`);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await api.applyMerchant(
        {
          legalName,
          tradeName: tradeName || legalName,
          category,
          roomCount: Number(rooms) || undefined,
          subcity,
          phone,
        },
        token,
      );
      notifyMerchantChanged();
      router.push(`/${locale}/merchant/pending`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit application');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MerchantOnboardingLayout>
      <div className="merchant-apply">
        <h1 className="merchant-apply__title">{t('title')}</h1>

        <div className="merchant-steps">
          {STEPS.map((key, i) => (
            <span key={key} className={`merchant-steps__item${i === step ? ' merchant-steps__item--active' : ''}${i < step ? ' merchant-steps__item--done' : ''}`}>
              {t(`steps.${key}`)}
            </span>
          ))}
          <span className="merchant-steps__count">{t('stepOf', { current: step + 1, total: STEPS.length })}</span>
        </div>

        <form onSubmit={handleSubmit} className="card merchant-apply__card">
          {step === 0 && (
            <>
              <h2>{t('businessDetails')}</h2>
              <p className="text-muted mb-2">{t('businessDetailsHint')}</p>
              <div className="merchant-form-grid">
                <div className="field">
                  <label htmlFor="legalName">{t('legalName')}</label>
                  <input id="legalName" className="input" placeholder="e.g. Selam Trading PLC" value={legalName} onChange={(e) => setLegalName(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="tradeName">{t('tradeName')}</label>
                  <input id="tradeName" className="input" placeholder="e.g. Abyssinia Grand Hotel" value={tradeName} onChange={(e) => setTradeName(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="category">{t('category')}</label>
                  <select id="category" className="select" value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
                    <option value="hotel">Hotel</option>
                    <option value="apartment">Apartment</option>
                    <option value="guesthouse">Guesthouse</option>
                    <option value="restaurant">Restaurant</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rooms">{t('roomCount')}</label>
                  <input id="rooms" className="input" type="number" min={1} value={rooms} onChange={(e) => setRooms(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="subcity">{t('subcity')}</label>
                  <select id="subcity" className="select" value={subcity} onChange={(e) => setSubcity(e.target.value)}>
                    {['Bole', 'Kazanchis', 'Piassa', 'Kirkos', 'Arada'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="phone">{t('phone')}</label>
                  <input id="phone" className="input" placeholder="+251 911 234 567" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <aside className="merchant-apply__tip card card--glass">
                <p className="section-label">{t('whyTitle')}</p>
                <p className="text-muted" style={{ fontSize: '0.88rem' }}>
                  {t('whyBody')}
                </p>
              </aside>
            </>
          )}

          {step === 1 && (
            <div>
              <h2>{t('verificationTitle')}</h2>
              <p className="text-muted mb-2">{t('verificationHint')}</p>
              <div className="merchant-upload-grid">
                {['tradeLicense', 'tinCertificate', 'ownerId'].map((doc) => (
                  <div key={doc} className="merchant-upload">
                    <span aria-hidden>📄</span>
                    <p>{t(`documents.${doc}`)}</p>
                    <button type="button" className="btn btn--ghost btn--sm">
                      {t('upload')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2>{t('payoutTitle')}</h2>
              <p className="text-muted mb-2">{t('payoutHint')}</p>
              <div className="field">
                <label>{t('bankName')}</label>
                <input className="input" placeholder="Commercial Bank of Ethiopia" />
              </div>
              <div className="field mt-1">
                <label>{t('accountNumber')}</label>
                <input className="input" placeholder="1000…" />
              </div>
              <div className="alert alert--info mt-2">{t('payoutPlaceholder')}</div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2>{t('previewTitle')}</h2>
              <dl className="detail-list mt-2">
                <div className="detail-list__row">
                  <dt>{t('legalName')}</dt>
                  <dd>{legalName || '—'}</dd>
                </div>
                <div className="detail-list__row">
                  <dt>{t('tradeName')}</dt>
                  <dd>{tradeName || '—'}</dd>
                </div>
                <div className="detail-list__row">
                  <dt>{t('subcity')}</dt>
                  <dd>{subcity}</dd>
                </div>
              </dl>
            </div>
          )}

          {error && <div className="alert alert--error mt-2">{error}</div>}

          <div className="merchant-apply__actions">
            {step > 0 ? (
              <button type="button" className="btn btn--ghost" onClick={() => setStep(step - 1)}>
                ← {t('back')}
              </button>
            ) : (
              <span />
            )}
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? '…' : step === STEPS.length - 1 ? t('submit') : `${t('continue')} →`}
            </button>
          </div>
        </form>
      </div>
    </MerchantOnboardingLayout>
  );
}
