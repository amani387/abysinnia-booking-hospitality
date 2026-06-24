'use client';

import type { BookingSummary } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { api, getToken } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

type Tab = 'upcoming' | 'past' | 'cancelled';

export default function BookingsPage() {
  const t = useTranslations('bookings');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const { email, ready } = useAuth();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace(`/${locale}/login`);
      return;
    }

    setLoading(true);
    api
      .listBookings(token, tab)
      .then(setBookings)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [tab, locale, router]);

  const displayName = email?.split('@')[0] ?? 'Guest';

  return (
    <div className="page">
      <SiteHeader />
      <main className="section">
        <div className="container">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, var(--surface-high), var(--primary-container))',
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 600,
                  fontSize: '1.25rem',
                  color: 'var(--on-primary)',
                }}
                aria-hidden
              >
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
                  {ready ? displayName : t('title')}
                </h1>
                <p className="text-muted" style={{ fontSize: '0.88rem' }}>
                  {t('memberStatus')}
                </p>
              </div>
            </div>
          </div>

          <div className="tabs mt-2" role="tablist">
            {(['upcoming', 'past', 'cancelled'] as Tab[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`tabs__item${tab === key ? ' tabs__item--active' : ''}`}
                onClick={() => setTab(key)}
              >
                {t(key)}
              </button>
            ))}
          </div>

          {loading && (
            <div className="grid mt-2">
              {[1, 2].map((i) => (
                <div key={i} className="skeleton" style={{ height: 120, borderRadius: 'var(--radius-lg)' }} />
              ))}
            </div>
          )}

          {!loading && bookings.length === 0 && (
            <div className="empty-state card mt-2">
              <p>{t('empty', { tab: t(tab) })}</p>
              <Link href={`/${locale}`} className="btn btn--ghost mt-2">
                {t('browse')}
              </Link>
            </div>
          )}

          {!loading && bookings.length > 0 && (
            <div className="booking-list mt-2">
              {bookings.map((b) => (
                <Link
                  key={b.bookingId}
                  href={`/${locale}/bookings/${b.bookingId}`}
                  className="card card--interactive booking-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', padding: 0, overflow: 'hidden' }}
                >
                  <div style={{ display: 'flex', height: 100, background: 'linear-gradient(135deg, #222a3d, #131b2e)' }} aria-hidden />
                  <div style={{ padding: '1rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                    <div>
                      <span className={`badge badge--${b.status === 'confirmed' ? 'confirmed' : b.status === 'cancelled' ? 'cancelled' : 'status'}`}>
                        {b.status}
                      </span>
                      <p className="booking-row__property" style={{ marginTop: '0.5rem' }}>
                        {b.propertyName}
                      </p>
                      <p className="booking-row__room text-muted">{b.roomName}</p>
                    </div>
                    <div className="booking-row__meta">
                      <p className="booking-row__date">
                        {b.checkIn
                          ? new Date(b.checkIn).toLocaleDateString(locale, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })
                          : '—'}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
