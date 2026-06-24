'use client';

import type { PropertySummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';

interface PropertyCardProps {
  property: PropertySummary;
  locale: string;
  checkIn?: string;
  checkOut?: string;
}

export function PropertyCard({ property, locale, checkIn, checkOut }: PropertyCardProps) {
  const categoryLabel = property.category === 'dine' ? 'Restaurant' : 'Hotel';
  const qs = new URLSearchParams();
  if (checkIn) qs.set('checkIn', checkIn);
  if (checkOut) qs.set('checkOut', checkOut);
  const query = qs.toString();

  return (
    <Link
      href={`/${locale}/properties/${property.id}${query ? `?${query}` : ''}`}
      className="card card--interactive property-card"
    >
      <div className="property-card__visual" aria-hidden>
        {property.isLive && (
          <span className="property-card__badge">
            <span className="badge badge--live">Top Rated</span>
          </span>
        )}
      </div>
      <div className="property-card__body">
        <div className="property-card__top">
          <h2 className="property-card__name">{property.name}</h2>
        </div>
        <p className="property-card__meta">
          {property.subcity}
          <span className="badge badge--category" style={{ marginLeft: '0.5rem' }}>
            {categoryLabel}
          </span>
          {property.rating != null && (
            <span style={{ marginLeft: '0.5rem' }}>★ {property.rating.toFixed(1)}</span>
          )}
        </p>
        <div className="property-card__footer">
          <p className="property-card__price">
            {property.priceFrom?.toLocaleString() ?? '—'} ETB
            <span> / night</span>
          </p>
          <span className="btn btn--ghost btn--sm">Details</span>
        </div>
      </div>
    </Link>
  );
}
