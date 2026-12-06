'use client';

import type { AdminVerificationRow, MerchantPropertySummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { AdminLayout, useAdminSummary } from '@/components/admin/AdminLayout';
import { APPLICATION_SLA_HOURS, LISTING_SLA_HOURS, Skeleton, SlaText, bothDates, slaFor } from '@/components/admin/adminUi';
import { Icon } from '@/components/guest/ui';
import { api, getToken } from '@/lib/api-client';

/** Admin home: what is waiting, oldest first. */
export default function AdminOverviewPage() {
  const t = useTranslations('admin.overview');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const summary = useAdminSummary();
  const [applications, setApplications] = useState<AdminVerificationRow[] | null>(null);
  const [listings, setListings] = useState<MerchantPropertySummary[] | null>(null);
  const [error, setError] = useState('');
  const base = `/${locale}/admin`;

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    Promise.all([api.listAdminVerifications(token, 'pending'), api.listAdminProperties(token, 'pending')])
      .then(([apps, props]) => {
        const oldest = <T extends { submittedAt?: string }>(list: T[]) => [...list].sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? '')).slice(0, 6);
        setApplications(oldest(apps));
        setListings(oldest(props));
      })
      .catch((err) => setError(err instanceof Error ? err.message : t('loadFailed')));
  }, [t]);

  const kpis = [
    { key: 'applications', value: summary?.verifications?.pending, href: `${base}/verifications`, icon: 'verified_user', tone: 'is-review' },
    { key: 'listings', value: summary?.properties?.pending, href: `${base}/properties`, icon: 'map', tone: 'is-review' },
    { key: 'merchants', value: summary?.verifications?.approved, href: `${base}/verifications`, icon: 'storefront', tone: 'is-ok' },
    { key: 'live', value: summary?.properties?.live, href: `${base}/properties`, icon: 'public', tone: 'is-ok' },
  ];

  return (
    <AdminLayout crumbs={[{ label: t('title') }]}>
      <div className="ad-head">
        <div>
          <h1>{t('title')}</h1>
          <p>{t('subtitle')}</p>
        </div>
      </div>

      {error && (
        <div className="ad-alert" role="alert">
          <Icon name="error" />
          {error}
        </div>
      )}

      <div className="ad-kpis">
        {kpis.map((k) => (
          <Link key={k.key} href={k.href} className="ad-kpi" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span>{t(`kpi.${k.key}`)}</span>
            <strong>{k.value ?? '–'}</strong>
            <small>{t(`kpiHint.${k.key}`)}</small>
            <i className={k.tone}>
              <Icon name={k.icon} />
            </i>
          </Link>
        ))}
      </div>

      <div className="ad-review" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <section className="ad-card ad-table-card">
          <div className="ad-card__pad" style={{ paddingBottom: 12 }}>
            <div className="ad-card__head" style={{ marginBottom: 0 }}>
              <h2>{t('oldestApplications')}</h2>
              <Link className="ad-btn" href={`${base}/verifications`}>
                {t('openQueue')}
                <Icon name="arrow_forward" />
              </Link>
            </div>
          </div>
          {!applications ? (
            <Skeleton rows={4} />
          ) : applications.length === 0 ? (
            <Clear label={t('noApplications')} />
          ) : (
            <table className="ad-table">
              <tbody>
                {applications.map((a) => (
                  <tr key={a.verificationId} onClick={() => router.push(`${base}/verifications/${a.verificationId}`)}>
                    <td>
                      <strong>{a.tradeName || a.legalName}</strong>
                      <small>
                        {a.refId} · {bothDates(a.submittedAt, locale).greg}
                      </small>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <SlaText sla={slaFor(a.submittedAt, true, APPLICATION_SLA_HOURS)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="ad-card ad-table-card" style={{ marginTop: 0 }}>
          <div className="ad-card__pad" style={{ paddingBottom: 12 }}>
            <div className="ad-card__head" style={{ marginBottom: 0 }}>
              <h2>{t('listingsWaiting')}</h2>
              <Link className="ad-btn" href={`${base}/properties`}>
                {t('openQueue')}
                <Icon name="arrow_forward" />
              </Link>
            </div>
          </div>
          {!listings ? (
            <Skeleton rows={4} />
          ) : listings.length === 0 ? (
            <Clear label={t('noListings')} />
          ) : (
            <table className="ad-table">
              <tbody>
                {listings.map((p) => (
                  <tr key={p.id} onClick={() => router.push(`${base}/properties/${p.id}`)}>
                    <td>
                      <strong>{p.name}</strong>
                      <small>
                        {p.ownerName ?? p.ownerEmail ?? '—'} · {t('spots', { count: p.roomCount ?? 0 })}
                      </small>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <SlaText sla={slaFor(p.submittedAt, true, LISTING_SLA_HOURS)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}

function Clear({ label }: { label: string }) {
  return (
    <div className="ad-empty" style={{ minHeight: 180, padding: 24 }}>
      <span className="ad-empty__icon" style={{ width: 44, height: 44, marginBottom: 12 }}>
        <Icon name="check_circle" />
      </span>
      <p style={{ margin: 0 }}>{label}</p>
    </div>
  );
}
