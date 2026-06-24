'use client';

import type { BookingDetail, CancellationResponse } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { api, getToken } from '@/lib/api-client';

export default function BookingDetailPage() {
  const t = useTranslations('bookings');
  const { locale, bookingId } = useParams<{ locale: string; bookingId: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [cancelResult, setCancelResult] = useState<CancellationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = getToken();
    if (!token || !bookingId) {
      router.replace(`/${locale}/login`);
      return;
    }

    api
      .getBooking(bookingId, token)
      .then(setBooking)
      .catch(() => setError('Booking not found'))
      .finally(() => setLoading(false));
  }, [bookingId, locale, router]);

  async function handleCancel() {
    const token = getToken();
    if (!token || !bookingId) return;
    if (!window.confirm(t('cancelConfirm'))) return;

    setCancelling(true);
    setError('');
    try {
      const result = await api.cancelBooking(bookingId, token);
      setCancelResult(result);
      const updated = await api.getBooking(bookingId, token);
      setBooking(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed');
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <SiteHeader />
        <main className="section container">
          <div className="skeleton" style={{ height: 200, borderRadius: 'var(--radius-lg)' }} />
        </main>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="page">
        <SiteHeader />
        <main className="section container">
          <div className="alert alert--error">{error || 'Not found'}</div>
          <Link href={`/${locale}/bookings`} className="back-link mt-2">
            ← {t('title')}
          </Link>
        </main>
      </div>
    );
  }

  const canCancel = booking.status === 'confirmed';

  return (
    <div className="page">
      <SiteHeader />
      <main className="section">
        <div className="container container--narrow">
          <Link href={`/${locale}/bookings`} className="back-link">
            ← {t('title')}
          </Link>

          <div className="card mt-2" style={{ padding: '1.75rem' }}>
            <p className="section-label">{t('detail')}</p>
            <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
              {booking.propertyName}
            </h1>
            <p className="text-muted">{booking.roomName}</p>

            <dl className="detail-list mt-2">
              <div className="detail-list__row">
                <dt>{t('checkIn')}</dt>
                <dd>{booking.checkIn ? new Date(booking.checkIn).toLocaleString(locale) : '—'}</dd>
              </div>
              {'checkOut' in booking && (booking as { checkOut?: string }).checkOut && (
                <div className="detail-list__row">
                  <dt>{t('checkOut')}</dt>
                  <dd>{new Date((booking as { checkOut: string }).checkOut).toLocaleString(locale)}</dd>
                </div>
              )}
              <div className="detail-list__row">
                <dt>{t('status')}</dt>
                <dd>
                  <span className={`badge badge--status badge--${booking.status}`}>{booking.status}</span>
                </dd>
              </div>
              <div className="detail-list__row">
                <dt>{t('payment')}</dt>
                <dd>{booking.paymentStatus}</dd>
              </div>
              {booking.refundStatus && booking.refundStatus !== 'none' && (
                <div className="detail-list__row">
                  <dt>{t('refund')}</dt>
                  <dd>{booking.refundStatus}</dd>
                </div>
              )}
            </dl>

            {cancelResult && (
              <div className="alert alert--success mt-2">
                {t('cancelledMessage', { amount: (cancelResult.refundAmount ?? 0).toLocaleString() })}
              </div>
            )}

            {error && <div className="alert alert--error mt-2">{error}</div>}

            {canCancel && (
              <button
                type="button"
                className="btn btn--ghost btn--block mt-2"
                onClick={handleCancel}
                disabled={cancelling}
                style={{ borderColor: 'rgba(196, 92, 92, 0.4)', color: '#e8a0a0' }}
              >
                {cancelling ? t('cancelling') : t('cancel')}
              </button>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
