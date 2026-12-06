'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { MerchantPropertySummary } from '@ethiopia-booking/api-types';
import '@/components/erp/erp.css';
import { Icon } from '@/components/guest/ui';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import '@/components/merchant/empty.css';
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

      {!loading && filter === 'all' && (properties.length === 0 || properties.some((p) => !p.roomCount)) && (
        <>
          <div className="mp-empty">
            <section className="mp-empty__card">
              <div className="mp-empty__top">
                <span className="mp-empty__icon">
                  <Icon name="apartment" />
                </span>
                <span className="mp-empty__tag">{properties.length ? t('empty.countTag', { count: properties.length }) : t('empty.noneTag')}</span>
              </div>
              <h3>{properties.length ? t('empty.anotherTitle') : t('empty.firstTitle')}</h3>
              <p>{t('empty.firstBody')}</p>
              <div className="mp-empty__actions">
                <Link href={`/${locale}/merchant/properties/new`} className="mp-btn">
                  + {t('addProperty')}
                </Link>
              </div>
            </section>
            {(() => {
              const target = properties.find((p) => !p.roomCount);
              const builder = target ? `/${locale}/merchant/properties/${target.id}/floor-plan` : `/${locale}/merchant/properties/new`;
              return (
                <section className="mp-empty__card">
                  <div className="mp-empty__top">
                    <span className="mp-empty__icon">
                      <Icon name="map" />
                    </span>
                    <span className="mp-empty__tag">{t('empty.mapTag')}</span>
                  </div>
                  <h3>{target ? t('empty.mapTitleFor', { name: target.name ?? '' }) : t('empty.mapTitle')}</h3>
                  <p>{target ? t('empty.mapBody') : t('empty.mapBodyFirst')}</p>
                  <div className="mp-empty__actions">
                    <Link href={builder} className="mp-btn">
                      {t('empty.openBuilder')}
                    </Link>
                    <Link href={builder} className="mp-btn mp-btn--ghost">
                      {t('empty.useTemplate')}
                    </Link>
                  </div>
                </section>
              );
            })()}
          </div>
          {properties.length === 0 && (
            <div className="mp-strip">
              <span className="mp-strip__icon">
                <Icon name="verified_user" />
              </span>
              <div>
                <strong>{t('empty.stripTitle')}</strong>
                <small>{t('empty.stripBody')}</small>
              </div>
              <span>Addis Ababa • ETB</span>
            </div>
          )}
        </>
      )}

      <div className="merchant-property-grid mt-2" hidden={!loading && properties.length === 0 && filter === 'all'}>
        {loading ? (
          <div className="skeleton card" style={{ height: 220 }} />
        ) : (
          properties.map((p) => (
            <article key={p.id} className="card merchant-property-card">
              <div className={`merchant-property-card__image${p.listingStatus === 'draft' ? ' merchant-property-card__image--draft' : ''}`} aria-hidden />
              <span className={`erp-pill erp-pill--${p.listingStatus ?? 'draft'}`}>{t(`status.${p.listingStatus ?? 'draft'}`)}</span>
              <h3>{p.name}</h3>
              <p className="text-muted">
                {p.subcity}, Addis Ababa
              </p>
              {p.priceFrom != null && (
                <p className="merchant-property-card__stats">
                  {p.roomCount} rooms · Br {p.priceFrom.toLocaleString()}
                </p>
              )}
              {p.listingStatus === 'changes_requested' && p.reviewNote && (
                <div className="erp-note erp-note--warn" style={{ marginTop: 8 }}>
                  <div>
                    <strong>{t('changesRequested')}</strong>
                    <p>{p.reviewNote}</p>
                  </div>
                </div>
              )}
              <div className="merchant-property-card__actions">
                <Link href={`/${locale}/merchant/properties/${p.id}/floor-plan`} className="btn btn--ghost btn--sm">
                  {t('floorPlan')}
                </Link>
                {(p.listingStatus === 'draft' || p.listingStatus === 'changes_requested') && (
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
