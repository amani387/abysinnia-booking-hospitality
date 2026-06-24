'use client';

import { useTranslations } from 'next-intl';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';

export default function MerchantPlaceholderPage({ pageKey }: { pageKey: 'analytics' | 'payouts' }) {
  const t = useTranslations('merchant');
  return (
    <MerchantLayout title={t(`${pageKey}.title`)} breadcrumb={t(`${pageKey}.breadcrumb`)}>
      <div className="empty-state card">
        <div className="empty-state__icon" aria-hidden>
          ◌
        </div>
        <p>{t(`${pageKey}.placeholder`)}</p>
      </div>
    </MerchantLayout>
  );
}
