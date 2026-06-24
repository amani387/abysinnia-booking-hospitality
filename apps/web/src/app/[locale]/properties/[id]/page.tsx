'use client';

import { Suspense } from 'react';
import type { PropertyDetail, RoomStatus } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, useCallback } from 'react';
import { FloorMap } from '@/components/FloorMap';
import { PaymentFlow } from '@/components/payment/PaymentFlow';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { useFloorPlanRealtime } from '@/hooks/useFloorPlanRealtime';
import { api, defaultCheckInDate, defaultCheckOutDate, getToken, toStayIso } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

export default function PropertyPage() {
  return (
    <Suspense
      fallback={
        <div className="page">
          <SiteHeader />
          <main className="section container">
            <div className="skeleton" style={{ height: 320, borderRadius: 'var(--radius-lg)' }} />
          </main>
        </div>
      }
    >
      <PropertyPageContent />
    </Suspense>
  );
}

function PropertyPageContent() {
  const t = useTranslations('property');
  const { locale, id } = useParams<{ locale: string; id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { isLoggedIn } = useAuth();

  const checkInDate = searchParams.get('checkIn') ?? defaultCheckInDate();
  const checkOutDate = searchParams.get('checkOut') ?? defaultCheckOutDate();

  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<RoomStatus | null>(null);
  const [lockId, setLockId] = useState<string | null>(null);
  const [lockExpiresAt, setLockExpiresAt] = useState<string | null>(null);
  const [step, setStep] = useState<'map' | 'payment'>('map');
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(false);

  const refreshProperty = useCallback(() => {
    if (!id) return;
    api.getProperty(id, { checkIn: checkInDate, checkOut: checkOutDate }).then(setProperty).catch(console.error);
  }, [id, checkInDate, checkOutDate]);

  useEffect(() => {
    refreshProperty();
  }, [refreshProperty]);

  useFloorPlanRealtime(id, refreshProperty);

  async function handleBook() {
    if (!selectedRoom || !property) return;
    const token = getToken();
    if (!token) {
      router.push(`/${locale}/login`);
      return;
    }

    const { checkIn, checkOut } = toStayIso(checkInDate, checkOutDate);

    setBooking(true);
    setError('');
    try {
      const lock = await api.createLock(
        {
          propertyId: property.id,
          roomId: selectedRoom.roomId,
          checkIn,
          checkOut,
          guests: 1,
        },
        token,
      );
      if (!lock.lockId || !lock.expiresAt) throw new Error('Could not lock room');
      setLockId(lock.lockId);
      setLockExpiresAt(lock.expiresAt);
      setStep('payment');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not lock room');
    } finally {
      setBooking(false);
    }
  }

  function handleLockExpired() {
    setStep('map');
    setLockId(null);
    setLockExpiresAt(null);
    setError('Your reservation lock expired. Please select the room again.');
    if (id) {
      api.getProperty(id, { checkIn: checkInDate, checkOut: checkOutDate }).then(setProperty);
    }
  }

  if (!property) {
    return (
      <div className="page">
        <SiteHeader />
        <main className="section container">
          <div className="skeleton" style={{ height: 32, width: 120, marginBottom: '1rem' }} />
          <div className="skeleton" style={{ height: 48, width: '60%', marginBottom: '0.75rem' }} />
          <div className="skeleton" style={{ height: 320, borderRadius: 'var(--radius-lg)' }} />
        </main>
      </div>
    );
  }

  const plan = property.floorPlans?.[0];
  const rooms = plan?.rooms ?? [];
  const priceFrom = rooms.find((r) => r.status === 'available')?.price ?? rooms[0]?.price ?? 0;

  return (
    <div className="page">
      <SiteHeader />

      <main className="section">
        <div className="container">
          <Link href={`/${locale}`} className="back-link">
            ← Back to search
          </Link>

          <div style={{ display: 'grid', gap: '1.5rem', marginTop: '0.5rem' }}>
            <div>
              <h1 className="page-title">{property.name}</h1>
              <p className="text-muted" style={{ fontSize: '0.88rem', marginTop: '0.35rem' }}>
                Addis Ababa, Ethiopia
              </p>
            </div>

            {step === 'map' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr',
                  gap: '0.75rem',
                }}
                className="property-gallery"
              >
                <div
                  className="summary-card__thumb"
                  style={{ height: 280, borderRadius: 'var(--radius-lg)' }}
                  aria-hidden
                />
              </div>
            )}
          </div>

          {step === 'map' && plan && (
            <div className="property-layout" style={{ marginTop: '1.5rem' }}>
              <div>
                <p className="section-label">{t('floorPlan')}</p>
                <p className="text-muted mb-2" style={{ fontSize: '0.88rem' }}>
                  {t('floorPlanHint')}
                </p>
                <FloorMap
                  svgContent={plan.svgContent ?? ''}
                  rooms={rooms}
                  selectedRoomId={selectedRoom?.roomId}
                  onRoomSelect={setSelectedRoom}
                />
              </div>

              <aside className="room-panel">
                <div className="card card--glass" style={{ padding: '1.25rem', marginBottom: '1rem' }}>
                  <p className="room-panel__price">
                    {priceFrom.toLocaleString()} <small style={{ fontSize: '0.5em', fontWeight: 400 }}>ETB / night</small>
                  </p>
                  <div className="field">
                    <label>{t('dates')}</label>
                    <input className="input" type="text" readOnly value={`${checkInDate} → ${checkOutDate}`} />
                  </div>
                  {!selectedRoom && (
                    <button className="btn btn--block mt-1" type="button" disabled>
                      {t('selectRoom')}
                    </button>
                  )}
                </div>

                {selectedRoom ? (
                  <div className="card card--glass">
                    <span className="badge badge--available">{t('available')}</span>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 600, marginTop: '0.5rem' }}>
                      {selectedRoom.name}
                    </h2>
                    <p className="room-panel__price">
                      {selectedRoom.price?.toLocaleString()} <small>ETB / night</small>
                    </p>
                    {selectedRoom.amenities && selectedRoom.amenities.length > 0 && (
                      <div className="amenity-list">
                        {selectedRoom.amenities.map((a) => (
                          <span key={a} className="amenity-tag">
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                    {error && <div className="alert alert--error mt-1">{error}</div>}
                    {!isLoggedIn && (
                      <div className="alert alert--warn mt-1">
                        <Link href={`/${locale}/login`}>Log in</Link> to reserve this room.
                      </div>
                    )}
                    <button
                      className="btn btn--block mt-2"
                      onClick={handleBook}
                      disabled={booking || selectedRoom.status !== 'available'}
                      style={{ background: 'var(--secondary-container)', color: '#fff', boxShadow: 'none' }}
                    >
                      {booking ? 'Locking…' : t('bookRoom')}
                    </button>
                  </div>
                ) : (
                  <div className="card card--glass empty-state" style={{ padding: '2rem 1.25rem' }}>
                    <div className="empty-state__icon" aria-hidden>
                      ⌖
                    </div>
                    <p>{t('tapRoom')}</p>
                  </div>
                )}
              </aside>
            </div>
          )}

          {step === 'payment' && lockId && lockExpiresAt && selectedRoom && (
            <div className="checkout-layout">
              <PaymentFlow
                lockId={lockId}
                lockExpiresAt={lockExpiresAt}
                amount={selectedRoom.price ?? 0}
                room={selectedRoom}
                propertyName={property.name}
                checkIn={checkInDate}
                checkOut={checkOutDate}
                onExpired={handleLockExpired}
                onSuccess={(bookingId) => router.push(`/${locale}/bookings/${bookingId}`)}
              />
            </div>
          )}

          {property.description && step === 'map' && (
            <div className="mt-2" style={{ maxWidth: '720px' }}>
              <p className="section-label">{t('about')}</p>
              <p className="page-desc">{property.description}</p>
            </div>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
