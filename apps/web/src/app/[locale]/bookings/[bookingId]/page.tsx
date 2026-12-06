'use client';

import type { BookingDetail } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useState } from 'react';
import { GuestChrome } from '@/components/GuestChrome';
import { EmptyState, Icon, PriceRows, VerifiedBadge } from '@/components/guest/ui';
import { useDialog } from '@/components/system/Dialog';
import { ApiError, api, getToken } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { formatEthiopian } from '@/lib/ethiopianDate';
import { bookingRef, clockTime, directionsUrl, etb, formatDate, freeCancellationUntil, refundShare } from '@/lib/guestFormat';

export default function BookingDetailPage() {
  return (
    <Suspense
      fallback={
        <GuestChrome>
          <div className="g-wrap g-confirm">
            <div className="g-skel" style={{ height: 360 }} />
          </div>
        </GuestChrome>
      }
    >
      <BookingDetailContent />
    </Suspense>
  );
}

function BookingDetailContent() {
  const t = useTranslations('guest.booking');
  const tv = useTranslations('guest.venue');
  const tc = useTranslations('guest.checkout');
  const { locale, bookingId } = useParams<{ locale: string; bookingId: string }>();
  const isNew = useSearchParams().get('new') === '1';
  const router = useRouter();
  const { email } = useAuth();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const dialog = useDialog();

  useEffect(() => {
    const token = getToken();
    if (!token || !bookingId) {
      router.replace(`/${locale}/login`);
      return;
    }
    api
      .getBooking(bookingId, token)
      .then(setBooking)
      .catch(() => setMissing(true));
  }, [bookingId, locale, router]);

  async function cancel() {
    const token = getToken();
    if (!token || !bookingId || !booking) return;
    const share = refundShare(booking.checkIn ?? '', booking.cancellationPolicy);
    const refund = Math.round((booking.amount ?? 0) * share);
    const ok = await dialog.confirm({
      tone: 'danger',
      icon: 'event_busy',
      title: t('cancelTitle'),
      body: (
        <>
          <p>
            {share === 1
              ? t('cancelFull', { amount: etb(refund) })
              : share > 0
                ? t('cancelPartial', { amount: etb(refund) })
                : t('cancelNone')}
          </p>
          <p>{t('cancelPermanent')}</p>
        </>
      ),
      confirmLabel: t('cancelYes'),
      cancelLabel: t('cancelKeep'),
    });
    if (!ok) return;
    setCancelling(true);
    setError('');
    setNotice('');
    try {
      const result = await api.cancelBooking(bookingId, token);
      setNotice((result.refundAmount ?? 0) > 0 ? t('refund', { amount: etb(result.refundAmount) }) : t('cancelledNoRefund'));
      setBooking(await api.getBooking(bookingId, token));
    } catch (err) {
      // fetch() rejects with a TypeError when the API cannot be reached at all.
      setError(err instanceof ApiError ? err.message : err instanceof TypeError ? t('offline') : t('cancelFailed'));
    } finally {
      setCancelling(false);
    }
  }

  function copyRef() {
    void navigator.clipboard?.writeText(bookingRef(bookingId)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }

  if (missing) {
    return (
      <GuestChrome>
        <div className="g-wrap g-confirm">
          <EmptyState
            icon="search_off"
            title={t('notFound')}
            action={
              <Link href={`/${locale}/bookings`} className="g-btn">
                {t('myBookings')}
              </Link>
            }
          />
        </div>
      </GuestChrome>
    );
  }

  if (!booking) {
    return (
      <GuestChrome>
        <div className="g-wrap g-confirm">
          <div className="g-skel" style={{ height: 120, marginBottom: 20 }} />
          <div className="g-skel" style={{ height: 300 }} />
        </div>
      </GuestChrome>
    );
  }

  const kind = booking.category === 'dine' ? 'dine' : 'stay';
  const checkIn = booking.checkIn ?? '';
  const checkOut = booking.checkOut ?? checkIn;
  const cancelled = booking.status === 'cancelled';
  const finished = !cancelled && Date.parse(checkOut) < Date.now();
  const started = Date.parse(checkIn) <= Date.now();
  const freeUntil = freeCancellationUntil(checkIn, booking.cancellationPolicy);
  const shareNow = refundShare(checkIn, booking.cancellationPolicy);
  const fmtDeadline = (d: Date) =>
    d.toLocaleString(locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  const policyHint =
    booking.cancellationPolicy === 'non_refundable'
      ? t('noRefund')
      : freeUntil && freeUntil.getTime() > Date.now()
        ? t('freeUntil', { date: fmtDeadline(freeUntil) })
        : shareNow > 0
          ? t('halfUntil', { date: fmtDeadline(new Date(Date.parse(checkIn) - 86_400_000)) })
          : t('refundEnded');
  const methodName = booking.paymentMethod ? tc(`methods.${booking.paymentMethod}` as 'methods.telebirr') : '';
  const place = [booking.subcity, booking.specificArea].filter(Boolean).join(', ');

  const title = cancelled ? t('cancelledTitle') : finished ? t('pastTitle') : isNew ? t('confirmed') : t('detail');
  const icon = cancelled ? 'event_busy' : finished ? 'task_alt' : 'check_circle';

  return (
    <GuestChrome>
      <div className="g-wrap g-confirm">
        <div className="g-confirm__hero">
          <span className={`g-confirm__icon${cancelled || finished ? ' g-confirm__icon--muted' : ''}`}>
            <Icon name={icon} />
          </span>
          <h1>{title}</h1>
          {isNew && !cancelled && email && <p>{t('savedTo', { email })}</p>}
          <div className="g-ref">
            {t('ref')} <strong>{bookingRef(booking.bookingId)}</strong>
            <button type="button" onClick={copyRef} aria-label={t('copy')} title={copied ? t('copied') : t('copy')}>
              <Icon name={copied ? 'check' : 'content_copy'} />
            </button>
          </div>
        </div>

        {notice && (
          <p className="g-alert g-alert--ok" style={{ marginBottom: 20 }}>
            <Icon name="check_circle" />
            {notice}
          </p>
        )}
        {error && (
          <p className="g-alert g-alert--error" role="alert" style={{ marginBottom: 20 }}>
            <Icon name="error" />
            {error}
          </p>
        )}

        <div className="g-confirm__grid">
          <section className="g-card g-card__body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 20, fontWeight: 600 }}>
                {booking.propertyId ? (
                  <Link href={`/${locale}/properties/${booking.propertyId}`}>{booking.propertyName}</Link>
                ) : (
                  booking.propertyName
                )}
              </h2>
              <VerifiedBadge label={tv('verified')} />
            </div>
            {place && (
              <p style={{ display: 'flex', gap: 6, alignItems: 'center', color: 'var(--g-muted)', marginTop: 4 }}>
                <Icon name="location_on" />
                {place}, Addis Ababa
              </p>
            )}
            <hr className="g-divider" />
            <p className="g-kicker">{t('reserved', { kind })}</p>
            <p style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, fontWeight: 500, fontSize: 15 }}>
              <Icon name={kind === 'stay' ? 'bed' : 'table_restaurant'} />
              {booking.roomName}
              {booking.area && !booking.roomName?.startsWith(booking.area) ? ` · ${booking.area}` : ''}
              {booking.roomCapacity ? ` · ${t('sleeps', { count: booking.roomCapacity })}` : ''}
            </p>
            <hr className="g-divider" />
            <div className="g-tiles" style={kind === 'dine' ? { gridTemplateColumns: '1fr' } : undefined}>
              <div className="g-tile">
                <small>
                  <Icon name="login" />
                  {kind === 'stay' ? t('checkIn') : t('reservation')}
                </small>
                <strong>{formatDate(checkIn, locale)}</strong>
                <span>
                  {formatEthiopian(checkIn.slice(0, 10), locale)} · {clockTime(checkIn)}
                </span>
              </div>
              {kind === 'stay' && (
                <div className="g-tile">
                  <small>
                    <Icon name="logout" />
                    {t('checkOut')}
                  </small>
                  <strong>{formatDate(checkOut, locale)}</strong>
                  <span>
                    {formatEthiopian(checkOut.slice(0, 10), locale)} · {clockTime(checkOut)}
                  </span>
                </div>
              )}
            </div>
          </section>

          <section className="g-card g-card__body">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600 }}>{t('receipt')}</h2>
              {cancelled ? (
                <span className="g-pill g-pill--muted">{t('status.cancelled')}</span>
              ) : (
                <span className="g-pill g-pill--ok">
                  <Icon name="check_circle" />
                  {methodName ? t('paidVia', { method: methodName }) : t('paid')}
                </span>
              )}
            </div>
            {booking.breakdown ? (
              <PriceRows
                price={{
                  units: booking.breakdown.units ?? 1,
                  subtotal: booking.breakdown.subtotal ?? 0,
                  serviceFee: booking.breakdown.serviceFee ?? 0,
                  vat: booking.breakdown.vat ?? 0,
                  total: booking.amount ?? booking.breakdown.total ?? 0,
                }}
                line={
                  kind === 'stay'
                    ? `${booking.roomName} (${tc('nights', { count: booking.breakdown.units ?? 1 })})`
                    : booking.roomName ?? ''
                }
                totalLabel={methodName ? t('paidVia', { method: methodName }) : t('paid')}
              />
            ) : (
              <div className="g-price">
                <div className="g-price__row g-price__row--total" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
                  <span>{t('paid')}</span>
                  <span>{etb(booking.amount)}</span>
                </div>
              </div>
            )}
            {!cancelled && (
              <p className="g-hint" style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginTop: 14 }}>
                <Icon name="info" />
                {policyHint}
              </p>
            )}
          </section>
        </div>

        <div className="g-actions">
          <a
            className="g-btn g-btn--ghost"
            href={directionsUrl(booking.propertyName, booking.subcity, booking.lat, booking.lng)}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="directions" />
            {t('directions')}
          </a>
          <button type="button" className="g-btn g-btn--ghost" onClick={() => window.print()}>
            <Icon name="download" />
            {t('download')}
          </button>
          {!cancelled && !started && (
            <button type="button" className="g-btn g-btn--danger" onClick={() => void cancel()} disabled={cancelling}>
              {cancelling ? t('cancelling') : t('cancel')}
            </button>
          )}
          <div className="g-actions__right">
            <Link href={`/${locale}`} className="g-btn g-btn--link">
              {t('home')}
            </Link>
            <Link href={`/${locale}/bookings`} className="g-btn">
              {t('myBookings')}
              <Icon name="arrow_forward" />
            </Link>
          </div>
        </div>
      </div>
    </GuestChrome>
  );
}
