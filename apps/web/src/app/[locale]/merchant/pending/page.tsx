'use client';

import { useTranslations } from 'next-intl';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { useMerchantSession } from '@/hooks/useMerchantSession';

export default function MerchantPendingPage() {
  const t = useTranslations('merchant.pending');
  const { refId, businessName, refresh } = useMerchantSession();

  return (
    <MerchantLayout locked>
      <div className="merchant-pending">
        <div className="card merchant-pending__card">
          <div className="merchant-pending__icon" aria-hidden>
            ⏳
          </div>
          <span className="badge badge--status">{t('badge')}</span>
          <h1 className="page-title mt-1">{t('title')}</h1>
          <p className="text-muted mt-1" style={{ maxWidth: '48ch', margin: '0 auto' }}>
            {t('body', { business: businessName || 'your business' })}
          </p>

          {refId && (
            <div className="merchant-pending__ref mt-2">
              <span>{t('refId')}</span>
              <strong>{refId}</strong>
              <button type="button" className="merchant-topbar__icon-btn" aria-label="Copy" onClick={() => navigator.clipboard?.writeText(refId)}>
                📋
              </button>
            </div>
          )}

          <div className="merchant-pending__meta mt-2">
            <div className="card card--glass">
              <span aria-hidden>📅</span>
              <p className="section-label">{t('estimated')}</p>
              <p>{t('estimatedValue')}</p>
            </div>
            <div className="card card--glass">
              <span aria-hidden>✉</span>
              <p className="section-label">{t('support')}</p>
              <p>merchants@abyssiniabooking.com</p>
            </div>
          </div>

          <button type="button" className="btn btn--ghost btn--block mt-2" onClick={() => void refresh()}>
            {t('refresh')}
          </button>
        </div>
      </div>
    </MerchantLayout>
  );
}
