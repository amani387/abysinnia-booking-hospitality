'use client';

import type { PropertySummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Icon, VerifiedBadge } from '@/components/guest/ui';
import { api } from '@/lib/api-client';
import { formatEthiopian } from '@/lib/ethiopianDate';
import { photoFor } from '@/lib/guestFormat';

/** Neighbouring sub-cities to suggest when an area is fully booked. */
const NEARBY: Record<string, [string, string]> = {
  Bole: ['Kirkos', 'Yeka'],
  Kirkos: ['Bole', 'Lideta'],
  Yeka: ['Bole', 'Gulele'],
  Arada: ['Kirkos', 'Gulele'],
  Lideta: ['Kirkos', 'Kolfe Keranio'],
  'Addis Ketema': ['Arada', 'Lideta'],
  'Kolfe Keranio': ['Lideta', 'Addis Ketema'],
  'Nifas Silk-Lafto': ['Kirkos', 'Akaky Kaliti'],
  Gulele: ['Arada', 'Yeka'],
  'Akaky Kaliti': ['Nifas Silk-Lafto', 'Bole'],
  'Lemi Kura': ['Bole', 'Yeka'],
};

const day = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', opts);
const plus = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * "No available spots in {area}": nearby sub-cities, the next free dates, and the area's own venues
 * (fully booked for these dates) so the guest still sees what is there.
 */
export function NoSpotsCard({
  kind,
  subcity,
  checkIn,
  checkOut,
  guests,
  onNearby,
  onShift,
}: {
  kind: 'stay' | 'dine';
  subcity: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  onNearby: (areas: string[]) => void;
  onShift: () => void;
}) {
  const t = useTranslations('guest.home.noSpots');
  const th = useTranslations('guest.home');
  const tv = useTranslations('guest.venue');
  const { locale } = useParams<{ locale: string }>();
  const [booked, setBooked] = useState<PropertySummary[]>([]);

  useEffect(() => {
    let live = true;
    api
      .searchProperties({ category: kind, subcity })
      .then((list) => live && setBooked(list.slice(0, 2)))
      .catch(() => live && setBooked([]));
    return () => {
      live = false;
    };
  }, [kind, subcity]);

  const nearby = NEARBY[subcity] ?? ['Bole', 'Kirkos'];
  const next = plus(checkIn, 1);
  const nextLabel =
    kind === 'dine'
      ? day(next, { month: 'short', day: 'numeric' })
      : `${day(next, { month: 'short', day: 'numeric' })}–${day(plus(checkOut, 1), { day: 'numeric' })}`;

  return (
    <>
      <div className="g-nospots">
        <span className="g-nospots__icon">
          <Icon name="event_busy" />
        </span>
        <h3>{t('title', { area: subcity })}</h3>
        <p>
          {t('body', {
            kind,
            date: day(checkIn, { month: 'short', day: 'numeric', year: 'numeric' }),
            eth: formatEthiopian(checkIn, locale),
          })}
        </p>
        <div className="g-nospots__actions">
          <button type="button" className="g-btn g-btn--lg" onClick={() => onNearby(nearby)}>
            {t('searchNearby', { a: nearby[0], b: nearby[1] })}
          </button>
          <button type="button" className="g-btn g-btn--ghost g-btn--lg" onClick={onShift}>
            {t('tryDates', { dates: nextLabel })}
          </button>
        </div>
      </div>

      {booked.map((p) => {
        const k = p.category === 'dine' ? 'dine' : 'stay';
        const href = `/${locale}/properties/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`;
        return (
          <article key={p.id} className="g-wide">
            <Link href={href} className="g-wide__photo" style={{ backgroundImage: `url(${photoFor(p.thumbnailUrl, k)})` }} aria-label={p.name}>
              <VerifiedBadge float label={tv('verified')} />
            </Link>
            <div className="g-wide__body">
              <div className="g-wide__head">
                <div>
                  <p className="g-wide__area">
                    {p.subcity} · {th(k)}
                  </p>
                  <h3>
                    <Link href={href}>{p.name}</Link>
                  </h3>
                </div>
                <div className="g-wide__price">
                  <small>{t('from')}</small>
                  <span>
                    <strong>ETB {(p.priceFrom ?? 0).toLocaleString('en-US')}</strong> {k === 'dine' ? th('perTable') : th('perNight')}
                  </span>
                </div>
              </div>
              {p.rating ? (
                <p className="g-wide__rating">
                  <Icon name="star" fill />
                  <strong>{p.rating.toFixed(1)}</strong>
                  {t('fullyBooked')}
                </p>
              ) : (
                <div className="g-noreviews">
                  <span className="g-noreviews__icon">
                    <Icon name="rate_review" />
                  </span>
                  <div>
                    <h4>{t('noReviewsTitle')}</h4>
                    <p>{t('noReviewsBody', { name: p.name ?? '' })}</p>
                  </div>
                  <button type="button" className="g-btn g-btn--ghost" disabled title={t('reviewAfterStay')}>
                    {t('writeReview')}
                  </button>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </>
  );
}
