'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { MerchantBookingRow, MerchantDashboard, MerchantPropertySummary } from '@ethiopia-booking/api-types';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';

function formatEtb(amount: number) {
  return `${amount.toLocaleString()} ETB`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function MerchantDashboardPage() {
  const t = useTranslations('merchant.dashboard');
  const { locale } = useParams<{ locale: string }>();
  const [dashboard, setDashboard] = useState<MerchantDashboard | null>(null);
  const [bookings, setBookings] = useState<MerchantBookingRow[]>([]);
  const [properties, setProperties] = useState<MerchantPropertySummary[]>([]);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    Promise.all([
      api.getMerchantDashboard(token),
      api.listMerchantBookings(token, { status: 'upcoming' }),
      api.listMerchantProperties(token),
    ]).then(([dash, rows, props]) => {
      setDashboard(dash);
      setBookings(rows.slice(0, 5));
      setProperties(props.slice(0, 3));
    }).catch(console.error);
  }, []);

  const stats = dashboard
    ? [
        { label: t('totalBookings'), value: String(dashboard.totalBookings), trend: '', up: true },
        { label: t('revenueMtd'), value: formatEtb(dashboard.revenueMtd ?? 0), trend: '', up: true },
        { label: t('occupancy'), value: `${dashboard.occupancyRate}%`, trend: '', up: true },
        { label: t('pendingActions'), value: String(dashboard.pendingActions), trend: '', up: true },
      ]
    : [];

  return (
    <MerchantLayout
      breadcrumb={t('breadcrumb')}
      footer={
        <p>
          © {new Date().getFullYear()} AbyssiniaBooking Merchant.{' '}
          <Link href="#">{t('privacy')}</Link> · <Link href="#">{t('terms')}</Link>
        </p>
      }
    >
      <div className="merchant-stats">
        {dashboard
          ? stats.map((s) => (
              <div key={s.label} className="card merchant-stat">
                <p className="merchant-stat__label">{s.label}</p>
                <p className="merchant-stat__value">{s.value}</p>
              </div>
            ))
          : Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="card merchant-stat">
                <div className="skeleton" style={{ height: 64 }} />
              </div>
            ))}
      </div>

      <div className="merchant-split mt-2">
        <section className="card">
          <div className="section-head">
            <h2>{t('recentBookings')}</h2>
            <Link href={`/${locale}/merchant/bookings`} className="nav-link">
              {t('viewAll')}
            </Link>
          </div>
          <div className="merchant-table-wrap">
            <table className="merchant-table">
              <thead>
                <tr>
                  <th>{t('guest')}</th>
                  <th>{t('property')}</th>
                  <th>{t('date')}</th>
                  <th>{t('status')}</th>
                  <th>{t('amount')}</th>
                </tr>
              </thead>
              <tbody>
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-muted">
                      {t('viewAll')}
                    </td>
                  </tr>
                ) : (
                  bookings.map((row) => (
                    <tr key={row.bookingId}>
                      <td>{row.guestName}</td>
                      <td>{row.propertyName}</td>
                      <td>{formatDate(row.checkIn ?? '')}</td>
                      <td>
                        <span className={`badge badge--${row.status === 'confirmed' ? 'confirmed' : 'status'}`}>{row.status}</span>
                      </td>
                      <td>{formatEtb(row.amount ?? 0)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="section-head">
            <h2>{t('yourProperties')}</h2>
            <Link href={`/${locale}/merchant/properties/new`} className="btn btn--sm">
              +
            </Link>
          </div>
          <div className="merchant-property-list">
            {properties.length === 0 ? (
              <p className="text-muted">{t('yourProperties')}</p>
            ) : (
              properties.map((p) => (
                <Link key={p.id} href={`/${locale}/merchant/properties/${p.id}/floor-plan`} className="merchant-property-mini">
                  <div className="merchant-property-mini__thumb" aria-hidden />
                  <div>
                    <span className={`badge badge--${p.listingStatus === 'live' ? 'live' : 'status'}`}>{p.listingStatus}</span>
                    <p className="merchant-property-mini__name">{p.name}</p>
                    <p className="text-muted" style={{ fontSize: '0.82rem' }}>
                      {p.subcity}, Addis Ababa
                    </p>
                  </div>
                </Link>
              ))
            )}
            <Link href={`/${locale}/merchant/properties/new`} className="merchant-property-mini">
              <div className="merchant-property-mini__thumb merchant-property-mini__thumb--draft" aria-hidden />
              <div>
                <p className="merchant-property-mini__name">+ {t('viewAll')}</p>
              </div>
            </Link>
          </div>
        </section>
      </div>

      <section className="card mt-2">
        <div className="section-head">
          <div>
            <h2>{t('revenueGrowth')}</h2>
            <p className="text-muted" style={{ fontSize: '0.85rem' }}>
              {t('revenueHint')}
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--sm">
            {t('downloadReport')}
          </button>
        </div>
        <div className="merchant-chart-placeholder" aria-hidden>
          {[40, 55, 48, 62, 58, 70, 85].map((h, i) => (
            <div key={i} className="merchant-chart-placeholder__bar" style={{ height: `${h}%`, opacity: i === 6 ? 1 : 0.35 }} />
          ))}
        </div>
      </section>
    </MerchantLayout>
  );
}
