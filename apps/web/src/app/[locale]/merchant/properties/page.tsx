'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { MerchantPropertySummary } from '@ethiopia-booking/api-types';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';

type Filter = 'all' | 'live' | 'draft' | 'pending';

export default function MerchantPropertiesPage() {
  const t = useTranslations('merchant.properties');
  const { locale } = useParams<{ locale: string }>();
  const [filter, setFilter] = useState<Filter>('all');
  const [properties, setProperties] = useState<MerchantPropertySummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    api
      .listMerchantProperties(token, filter)
      .then(setProperties)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [filter]);

  return (
    <MerchantLayout title={t('title')} breadcrumb={t('breadcrumb')}>
      <div className="section-head">
        <div>
          <p className="text-muted">{t('subtitle')}</p>
        </div>
        <Link href={`/${locale}/merchant/properties/new`} className="btn">
          + {t('addProperty')}
        </Link>
      </div>

      <div className="merchant-toolbar mt-1">
        <div className="tabs">
          {(['all', 'live', 'draft', 'pending'] as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`tabs__item${filter === key ? ' tabs__item--active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {t(`filters.${key}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="merchant-property-grid mt-2">
        {loading ? (
          <div className="skeleton card" style={{ height: 220 }} />
        ) : (
          properties.map((p) => (
            <article key={p.id} className="card merchant-property-card">
              <div className={`merchant-property-card__image${p.listingStatus === 'draft' ? ' merchant-property-card__image--draft' : ''}`} aria-hidden />
              <span className={`badge badge--${p.listingStatus === 'live' ? 'live' : 'status'}`}>{p.listingStatus}</span>
              <h3>{p.name}</h3>
              <p className="text-muted">
                {p.subcity}, Addis Ababa
              </p>
              {p.priceFrom != null && (
                <p className="merchant-property-card__stats">
                  {p.roomCount} rooms · Br {p.priceFrom.toLocaleString()}
                </p>
              )}
              <div className="merchant-property-card__actions">
                <Link href={`/${locale}/merchant/properties/${p.id}/floor-plan`} className="btn btn--ghost btn--sm">
                  {t('floorPlan')}
                </Link>
                {p.listingStatus === 'draft' && (
                  <Link href={`/${locale}/merchant/properties/new?id=${p.id}`} className="btn btn--ghost btn--sm">
                    {t('edit')}
                  </Link>
                )}
              </div>
            </article>
          ))
        )}

        <Link href={`/${locale}/merchant/properties/new`} className="merchant-property-card merchant-property-card--add">
          <span aria-hidden>+</span>
          <p>{t('addProperty')}</p>
        </Link>
      </div>
    </MerchantLayout>
  );
}
