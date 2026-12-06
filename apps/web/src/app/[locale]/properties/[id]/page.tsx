'use client';

import type { PropertyDetail, RoomStatus } from '@ethiopia-booking/api-types';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { FloorMap } from '@/components/FloorMap';
import { GuestChrome } from '@/components/GuestChrome';
import { Checkout } from '@/components/guest/Checkout';
import { EmptyState, Icon, PriceRows, SpotPill, VerifiedBadge, useHoldTimer, type SpotState } from '@/components/guest/ui';
import { useFloorPlanRealtime } from '@/hooks/useFloorPlanRealtime';
import { ApiError, api, defaultCheckInDate, defaultCheckOutDate, getToken, toStayIso } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { formatDate, formatRange, nightsBetween, priceReservation } from '@/lib/guestFormat';
import { VenueSkeleton } from '@/components/system/Skeletons';
import { forgetHold, readHold, rememberHold } from '@/lib/heldSpot';

const IsometricFloor = dynamic(() => import('@/components/dine/IsometricFloor').then((m) => m.IsometricFloor), {
  ssr: false,
  loading: () => <div className="g-skel" style={{ height: '100%' }} />,
});

type Lock = { lockId: string; expiresAt: string; roomId: string };

export default function PropertyPage() {
  return (
    <Suspense
      fallback={
        <GuestChrome>
          <VenueSkeleton label="Loading" />
        </GuestChrome>
      }
    >
      <VenuePage />
    </Suspense>
  );
}

function spotState(room: RoomStatus, selectedId: string | null, guests: number): SpotState | 'small' {
  if (room.roomId === selectedId) return 'sel';
  if (room.status === 'booked') return 'booked';
  if (room.status === 'pending') return 'held';
  if (room.status === 'offline') return 'offline';
  if ((room.capacity ?? 1) < guests) return 'small';
  return 'free';
}

function VenuePage() {
  const t = useTranslations('guest.venue');
  const th = useTranslations('guest.home');
  const { locale, id } = useParams<{ locale: string; id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { isLoggedIn, email: userEmail } = useAuth();

  const checkIn = searchParams.get('checkIn') ?? defaultCheckInDate();
  const checkOut = searchParams.get('checkOut') ?? defaultCheckOutDate();
  const guests = Math.max(1, Number(searchParams.get('guests')) || 1);

  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lock, setLock] = useState<Lock | null>(null);
  const [step, setStep] = useState<'select' | 'checkout'>('select');
  const [view, setView] = useState<'map' | 'list'>('map');
  const [error, setError] = useState('');
  const [holding, setHolding] = useState(false);
  const [conflict, setConflict] = useState<{ kind: 'taken' | 'expired'; room: RoomStatus; at?: string } | null>(null);
  const [alt, setAlt] = useState<string | null>(null);

  const refresh = useCallback(() => {
    if (!id) return;
    api
      .getProperty(id, { checkIn, checkOut })
      .then((p) => {
        setProperty(p);
        setMissing(false);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setMissing(true);
      });
  }, [id, checkIn, checkOut]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Back from signing in again (/continue → ?hold=…): pick the held spot up where the guest left it.
  const resumeId = searchParams.get('hold');
  useEffect(() => {
    const saved = readHold();
    const token = getToken();
    if (!saved || !token || saved.propertyId !== id || (resumeId && saved.lockId !== resumeId)) return;
    api
      .getLock(saved.lockId, token)
      .then((l) => {
        if (l.status !== 'active' || !l.expiresAt) return forgetHold(saved.lockId);
        setSelectedId(saved.roomId);
        setLock({ lockId: saved.lockId, expiresAt: l.expiresAt, roomId: saved.roomId });
        if (resumeId) setStep('checkout');
      })
      .catch(() => forgetHold(saved.lockId));
  }, [id, resumeId]);

  useEffect(() => {
    // Phones get the list: it is easier to tap than the 3D floor.
    if (window.innerWidth < 720) setView('list');
  }, []);

  useFloorPlanRealtime(id, refresh);

  const plan = property?.floorPlans?.[0];
  const rooms = useMemo(() => (property?.floorPlans ?? []).flatMap((p) => p.rooms ?? []), [property]);
  const category = property?.category === 'dine' ? 'dine' : 'stay';
  const kind = category === 'stay' ? 'stay' : 'dine';
  const selected = rooms.find((r) => r.roomId === selectedId) ?? null;
  const nights = nightsBetween(checkIn, checkOut);
  const price = selected ? priceReservation(selected.price ?? 0, category, checkIn, checkOut) : null;
  const isometric = plan?.scene === 'isometric' && rooms.some((r) => r.layout);
  const hasMap = isometric || !!plan?.svgContent;

  // Someone else took the spot we were looking at.
  useEffect(() => {
    if (selected && selected.status !== 'available' && lock?.roomId !== selected.roomId) {
      setSelectedId(null);
      setError('');
      setConflict({ kind: 'taken', room: selected });
    }
  }, [selected, lock]);

  const groups = useMemo(() => {
    const map = new Map<string, RoomStatus[]>();
    for (const room of rooms) {
      const area = room.layout?.area?.trim() || '';
      map.set(area, [...(map.get(area) ?? []), room]);
    }
    // Named areas in natural order (Room 2 before Room 10); unnamed spots last.
    return [...map.entries()].sort(([a], [b]) =>
      !a ? 1 : !b ? -1 : a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
    );
  }, [rooms]);

  const timer = useHoldTimer(lock?.expiresAt ?? null, () => {
    const held = rooms.find((r) => r.roomId === lock?.roomId);
    forgetHold(lock?.lockId);
    if (held) setConflict({ kind: 'expired', room: held, at: lock?.expiresAt });
    else setError(t('holdExpired'));
    setLock(null);
    setStep('select');
    refresh();
  });

  // Free spots closest to the one that was lost: same area first, then by distance on the floor.
  const nearby = useMemo(() => {
    if (conflict?.kind !== 'taken') return [];
    const lost = conflict.room;
    const dist = (r: RoomStatus) =>
      lost.layout && r.layout ? Math.hypot(lost.layout.x - r.layout.x, lost.layout.z - r.layout.z) : 999;
    return rooms
      .filter((r) => r.roomId !== lost.roomId && spotState(r, null, guests) === 'free')
      .sort((a, b) => {
        const sameA = a.layout?.area && a.layout.area === lost.layout?.area ? 0 : 1;
        const sameB = b.layout?.area && b.layout.area === lost.layout?.area ? 0 : 1;
        return sameA - sameB || dist(a) - dist(b);
      })
      .slice(0, 3);
  }, [conflict, rooms, guests]);
  const altRoom = nearby.find((r) => r.roomId === alt) ?? nearby[0];

  function choose(room: RoomStatus) {
    const state = spotState(room, selectedId, guests);
    if (state !== 'free' && state !== 'sel') return;
    setError('');
    setConflict(null);
    setSelectedId(room.roomId ?? null);
  }

  async function hold() {
    if (!selected || !property) return;
    if (lock && lock.roomId === selected.roomId) {
      setStep('checkout');
      window.scrollTo({ top: 0 });
      return;
    }
    const token = getToken();
    if (!token) {
      router.push(`/${locale}/login?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
      return;
    }
    setHolding(true);
    setError('');
    try {
      const stay = toStayIso(checkIn, checkOut);
      const result = await api.createLock(
        { propertyId: property.id, roomId: selected.roomId, checkIn: stay.checkIn, checkOut: stay.checkOut, guests },
        token,
      );
      if (!result.lockId || !result.expiresAt) throw new Error(t('taken'));
      setLock({ lockId: result.lockId, expiresAt: result.expiresAt, roomId: selected.roomId! });
      rememberHold({
        lockId: result.lockId,
        roomId: selected.roomId!,
        expiresAt: result.expiresAt,
        propertyId: property.id!,
        venue: property.name ?? '',
        room: selected.name ?? '',
        href: `${window.location.pathname}${window.location.search.replace(/[?&]hold=[^&]*/, '')}`,
      });
      setStep('checkout');
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED' && userEmail) {
        await api.resendVerification(userEmail).catch(() => undefined);
        const back = `${window.location.pathname}${window.location.search}`;
        router.push(`/${locale}/verify-email?email=${encodeURIComponent(userEmail)}&next=${encodeURIComponent(back)}`);
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setConflict({ kind: 'taken', room: selected });
        setSelectedId(null);
      } else {
        setError(err instanceof Error ? err.message : t('taken'));
      }
      refresh();
    } finally {
      setHolding(false);
    }
  }

  if (missing) {
    return (
      <GuestChrome>
        <div className="g-wrap">
          <EmptyState
            icon="travel_explore"
            title={t('notFound')}
            body={t('notFoundBody')}
            action={
              <Link href={`/${locale}`} className="g-btn">
                {t('back')}
              </Link>
            }
          />
        </div>
      </GuestChrome>
    );
  }

  if (!property) {
    return (
      <GuestChrome>
        <VenueSkeleton label={t('loading')} />
      </GuestChrome>
    );
  }

  const place = [property.subcity, property.specificArea].filter(Boolean).join(', ') || 'Addis Ababa';

  if (step === 'checkout' && lock && selected && price) {
    return (
      <Checkout
        property={property}
        room={selected}
        checkIn={checkIn}
        checkOut={checkOut}
        guests={guests}
        price={price}
        lockId={lock.lockId}
        holdLabel={timer.label}
        expired={timer.expired}
        onBack={() => setStep('select')}
        onSuccess={(bookingId) => {
          forgetHold(lock.lockId);
          router.push(`/${locale}/bookings/${bookingId}?new=1`);
        }}
      />
    );
  }

  const ctaLabel = !isLoggedIn
    ? t('signInToHold')
    : holding
      ? t('holding')
      : price
        ? t('hold', { total: `${price.total.toLocaleString('en-US')} ETB` })
        : t('pick', { kind });
  const cta = (
    <button type="button" className="g-btn g-btn--lg g-btn--block" onClick={() => void hold()} disabled={!selected || holding}>
      {ctaLabel}
      {price && !holding && <Icon name="arrow_forward" />}
    </button>
  );

  const bar = (
    <div className="g-subbar">
      <div className="g-wrap g-subbar__inner">
        <Link href={`/${locale}`} className="g-back">
          <Icon name="arrow_back" />
          {t('back')}
        </Link>
        <div className="g-subbar__title">
          <h1>{property.name}</h1>
          <p>{place}, Addis Ababa</p>
        </div>
        <VerifiedBadge label={t('verified')} />
        <div className="g-subbar__right">
          <span className="g-pill g-pill--live">{t('liveFloor')}</span>
        </div>
      </div>
    </div>
  );

  return (
    <GuestChrome bar={bar}>
      <div className="g-wrap g-venue">
        <div>
          <div className="g-card g-toolbar" style={{ marginBottom: 16 }}>
            {hasMap ? (
              <div className="g-seg g-seg--dark" role="tablist">
                <button type="button" role="tab" aria-selected={view === 'map'} className={view === 'map' ? 'is-on' : ''} onClick={() => setView('map')}>
                  <Icon name="map" />
                  {t('map')}
                </button>
                <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'is-on' : ''} onClick={() => setView('list')}>
                  <Icon name="list" />
                  {t('list')}
                </button>
              </div>
            ) : (
              <span />
            )}
            <div className="g-legend" aria-label="Legend">
              <span className="is-free">
                <Icon name="check_circle" />
                {t('free')}
              </span>
              <span className="is-held">
                <Icon name="schedule" />
                {t('held')}
              </span>
              <span className="is-booked">
                <Icon name="lock" />
                {t('booked')}
              </span>
              <span className="is-sel">
                <Icon name="radio_button_checked" />
                {t('selected')}
              </span>
            </div>
          </div>

          <section className="g-card g-card__body">
            <div className="g-floorhead">
              <div>
                <h2>{t('floorTitle', { kind })}</h2>
                <p>{t('floorHint', { kind })}</p>
              </div>
              <span className="g-tag">
                {kind === 'stay'
                  ? t('checkinTag', { date: formatRange(checkIn, checkOut, locale), nights })
                  : t('dineTag', { date: formatDate(checkIn, locale) })}
              </span>
            </div>

            {rooms.length === 0 ? (
              <EmptyState icon="floor_lamp" title={t('noFloor')} />
            ) : view === 'map' && hasMap ? (
              <div className="g-map3d">
                {isometric ? (
                  <IsometricFloor
                    width={plan?.width ?? 11}
                    depth={plan?.depth ?? 8}
                    rooms={rooms.filter((r) => r.layout)}
                    selectedRoomId={selectedId ?? undefined}
                    onSelect={choose}
                  />
                ) : (
                  <FloorMap
                    svgContent={plan?.svgContent ?? ''}
                    rooms={rooms}
                    selectedRoomId={selectedId ?? undefined}
                    onRoomSelect={choose}
                  />
                )}
              </div>
            ) : (
              <div className="g-floor">
                {groups.map(([area, list]) => (
                  <div className="g-area" key={area || 'other'}>
                    {groups.length > 1 && (
                      <h3>
                        <Icon name={kind === 'stay' ? 'meeting_room' : 'table_restaurant'} />
                        {area || t('otherSpots')}
                      </h3>
                    )}
                    <div className="g-spots">
                      {list.map((room) => {
                        const state = spotState(room, selectedId, guests);
                        const bookable = state === 'free' || state === 'sel';
                        return (
                          <button
                            key={room.roomId}
                            type="button"
                            className={`g-spot is-${state === 'small' || state === 'offline' ? 'booked' : state}`}
                            aria-pressed={state === 'sel'}
                            aria-disabled={!bookable}
                            disabled={!bookable}
                            onClick={() => choose(room)}
                            title={state === 'small' ? t('tooSmall', { count: guests }) : undefined}
                          >
                            <span className="g-spot__name">{room.name}</span>
                            <span className="g-spot__meta">
                              {kind === 'stay'
                                ? t('sleeps', { count: room.layout?.seats ?? room.capacity ?? 1 })
                                : t('seats', { count: room.layout?.seats ?? room.capacity ?? 1 })}
                              {room.amenities?.length ? ` · ${room.amenities.slice(0, 2).join(', ')}` : ''}
                            </span>
                            {state === 'small' ? (
                              <span className="g-pill g-pill--booked">
                                <Icon name="group" />
                                {t('tooSmall', { count: guests })}
                              </span>
                            ) : (
                              <SpotPill state={state} />
                            )}
                            <span className="g-spot__price">
                              <span>{kind === 'stay' ? th('perNight') : th('perTable')}</span>
                              <strong>{(room.price ?? 0).toLocaleString('en-US')} ETB</strong>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {(property.description || property.cancellationPolicy) && (
            <section className="g-about">
              {property.description && (
                <>
                  <h2>{t('about')}</h2>
                  <p>{property.description}</p>
                </>
              )}
              <h2 style={{ marginTop: 16 }}>{t('policy')}</h2>
              <p>{t('policyText', { policy: property.cancellationPolicy ?? 'flexible' })}</p>
            </section>
          )}
        </div>

        <aside className="g-venue__side">
          {conflict?.kind === 'taken' && (
            <section className="g-card g-conflict" role="alert">
              <div className="g-conflict__top">
                <span className="g-pill g-pill--danger">
                  <Icon name="warning" />
                  {t('conflict.takenChip')}
                </span>
                <button type="button" className="g-conflict__x" onClick={() => setConflict(null)} aria-label={t('conflict.dismiss')}>
                  <Icon name="close" />
                </button>
              </div>
              <h3>{t('conflict.takenTitle')}</h3>
              <p>{nearby.length ? t('conflict.takenBody', { name: conflict.room.name ?? '' }) : t('conflict.takenNone', { name: conflict.room.name ?? '' })}</p>
              {nearby.length > 0 && (
                <div className="g-conflict__box">
                  <div className="g-conflict__boxhead">
                    <span>{t('conflict.nearby')}</span>
                    <b>
                      <Icon name="check_circle" />
                      {t('conflict.instant')}
                    </b>
                  </div>
                  <div className="g-conflict__chips" role="radiogroup" aria-label={t('conflict.nearby')}>
                    {nearby.map((r) => {
                      const on = r.roomId === altRoom?.roomId;
                      return (
                        <button key={r.roomId} type="button" role="radio" aria-checked={on} className={on ? 'is-on' : ''} onClick={() => setAlt(r.roomId ?? null)}>
                          <Icon name={on ? 'check_circle' : 'radio_button_unchecked'} />
                          {t('conflict.chip', { name: r.name ?? '', area: r.layout?.area || 'none' })}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {altRoom && (
                <div className="g-conflict__foot">
                  <span>{t('conflict.rate', { price: `${(altRoom.price ?? 0).toLocaleString('en-US')} ETB` })}</span>
                  <button type="button" className="g-btn" onClick={() => choose(altRoom)}>
                    {t('conflict.select', { name: altRoom.name ?? '' })}
                    <Icon name="arrow_forward" />
                  </button>
                </div>
              )}
            </section>
          )}
          {conflict?.kind === 'expired' && (
            <section className="g-card g-conflict" role="alert">
              <div className="g-conflict__top">
                <span className="g-pill g-pill--held">
                  <Icon name="schedule" />
                  {t('conflict.expiredChip')}
                </span>
                <button type="button" className="g-conflict__x" onClick={() => setConflict(null)} aria-label={t('conflict.dismiss')}>
                  <Icon name="close" />
                </button>
              </div>
              <h3>{t('conflict.expiredTitle')}</h3>
              <p>
                {t.rich('conflict.expiredBody', {
                  name: conflict.room.name ?? '',
                  time: conflict.at ? new Date(conflict.at).toLocaleTimeString(locale === 'am' ? 'am-ET' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '',
                  b: (chunks) => <strong>{chunks}</strong>,
                })}
              </p>
              <div className="g-conflict__room">
                <span className="g-conflict__icon">
                  <Icon name={kind === 'stay' ? 'bed' : 'table_restaurant'} />
                </span>
                <div>
                  <strong>{conflict.room.name}</strong>
                  <small>{conflict.room.layout?.area ?? property.name}</small>
                </div>
                <div className="g-conflict__price">
                  <strong>{`${(conflict.room.price ?? 0).toLocaleString('en-US')} ETB`}</strong>
                  <small>{kind === 'stay' ? t('conflict.perNight') : t('conflict.perBooking')}</small>
                </div>
              </div>
              <div className="g-conflict__foot g-conflict__foot--end">
                <button type="button" className="g-btn g-btn--ghost" onClick={() => (setConflict(null), setSelectedId(null))}>
                  {t('conflict.pickAnother', { kind })}
                </button>
                <button
                  type="button"
                  className="g-btn"
                  disabled={spotState(rooms.find((r) => r.roomId === conflict.room.roomId) ?? conflict.room, null, guests) !== 'free'}
                  onClick={() => {
                    setSelectedId(conflict.room.roomId ?? null);
                    setConflict(null);
                  }}
                >
                  <Icon name="refresh" />
                  {t('conflict.holdAgain', { name: conflict.room.name ?? '' })}
                </button>
              </div>
            </section>
          )}
          {lock && selected && lock.roomId === selected.roomId && !timer.expired && (
            <div className="g-hold" role="timer" aria-live="polite">
              <Icon name="timer" />
              <span>
                <strong>{selected.name}</strong> · {t('heldFor', { time: timer.label })}
              </span>
            </div>
          )}
          <div className="g-card g-card__body">
            <h2 className="g-side-title">{t('breakdown')}</h2>
            <p className="g-side-sub">{t('breakdownSub', { name: property.name ?? '' })}</p>
            {selected && price ? (
              <>
                <PriceRows
                  price={price}
                  line={
                    kind === 'stay'
                      ? t('lineStay', { spot: selected.name ?? '', nights: price.units, rate: `${(selected.price ?? 0).toLocaleString('en-US')} ETB` })
                      : t('lineDine', { spot: selected.name ?? '' })
                  }
                />
                <p className="g-note">
                  <Icon name="check_circle" />
                  {t('nothingAdded')}
                </p>
              </>
            ) : (
              <p className="g-alert g-alert--info" style={{ marginBottom: 12 }}>
                <Icon name="touch_app" />
                {t('pick', { kind })}
              </p>
            )}
            {error && (
              <p className="g-alert g-alert--error" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="error" />
                {error}
              </p>
            )}
            <div className="g-cta-desktop">{cta}</div>
          </div>
        </aside>
      </div>
      {selected && <div className="g-mobile-cta">{cta}</div>}
    </GuestChrome>
  );
}
