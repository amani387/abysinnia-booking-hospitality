'use client';

import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { PropertyCard } from '@/components/PropertyCard';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { api, defaultCheckInDate, defaultCheckOutDate } from '@/lib/api-client';

const POPULAR_AREAS = [
  { name: 'Bole', count: 12 },
  { name: 'Kazanchis', count: 8 },
  { name: 'Old Airport', count: 15 },
  { name: 'Piassa', count: 10 },
];

const MAP_PINS = [
  { top: '22%', left: '35%' },
  { top: '45%', left: '58%' },
  { top: '68%', left: '28%' },
  { top: '38%', left: '72%' },
  { top: '55%', left: '45%' },
];

export default function HomePage() {
  const t = useTranslations('home');
  const tc = useTranslations('common');
  const { locale } = useParams<{ locale: string }>();
  const [subcity, setSubcity] = useState('Addis Ababa');
  const [category, setCategory] = useState<'stay' | 'dine'>('stay');
  const [checkIn, setCheckIn] = useState(defaultCheckInDate);
  const [checkOut, setCheckOut] = useState(defaultCheckOutDate);
  const [guests, setGuests] = useState(2);
  const [results, setResults] = useState<Awaited<ReturnType<typeof api.searchProperties>>>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [dateError, setDateError] = useState('');

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    if (checkOut <= checkIn) {
      setDateError(t('dateError'));
      return;
    }
    setDateError('');
    setLoading(true);
    setSearched(true);
    try {
      const searchSubcity = subcity === 'Addis Ababa' ? 'Bole' : subcity;
      const data = await api.searchProperties({ subcity: searchSubcity, category, checkIn, checkOut });
      setResults(data);
    } finally {
      setLoading(false);
    }
  }

  function searchArea(area: string) {
    setSubcity(area);
    setSearched(true);
    setLoading(true);
    api
      .searchProperties({ subcity: area, category, checkIn, checkOut })
      .then(setResults)
      .finally(() => setLoading(false));
  }

  return (
    <div className="page">
      <SiteHeader />

      <main className="section">
        <div className="container">
          <section className="hero">
            <h1 className="hero__title">{t('title')}</h1>
            <p className="hero__title-am">{t('titleAm')}</p>

            <form onSubmit={onSearch} className="search-bar">
              <div className="search-bar__segment" style={{ flex: '0 0 auto', borderRight: 'none' }}>
                <label>{t('categoryStay')} / {t('categoryDine')}</label>
                <div className="search-bar__toggle">
                  <button
                    type="button"
                    className={category === 'stay' ? 'is-active' : ''}
                    onClick={() => setCategory('stay')}
                  >
                    {t('categoryStay')}
                  </button>
                  <button
                    type="button"
                    className={category === 'dine' ? 'is-active' : ''}
                    onClick={() => setCategory('dine')}
                  >
                    {t('categoryDine')}
                  </button>
                </div>
              </div>

              <div className="search-bar__segment">
                <label htmlFor="subcity">{t('searchPlaceholder')}</label>
                <input
                  id="subcity"
                  value={subcity}
                  onChange={(e) => setSubcity(e.target.value)}
                  placeholder="Addis Ababa"
                />
              </div>

              <div className="search-bar__segment">
                <label htmlFor="checkIn">{t('checkIn')}</label>
                <input
                  id="checkIn"
                  type="date"
                  value={checkIn}
                  min={defaultCheckInDate()}
                  onChange={(e) => setCheckIn(e.target.value)}
                />
              </div>

              <div className="search-bar__segment">
                <label htmlFor="checkOut">{t('checkOut')}</label>
                <input
                  id="checkOut"
                  type="date"
                  value={checkOut}
                  min={checkIn}
                  onChange={(e) => setCheckOut(e.target.value)}
                />
              </div>

              <div className="search-bar__segment">
                <label htmlFor="guests">{t('guests')}</label>
                <select id="guests" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? t('guest') : t('guestsLabel')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="search-bar__submit">
                <button type="submit" className="btn" disabled={loading} aria-label={tc('search')}>
                  {loading ? tc('loading') : '🔍'}
                </button>
              </div>
            </form>

            {dateError && <div className="alert alert--error mt-2">{dateError}</div>}
          </section>

          <div className="home-split">
            <div>
              <div className="section-head">
                <div>
                  <h2>{t('luxuryDestinations')}</h2>
                  <p>{t('luxuryCount', { count: results.length || 24 })}</p>
                </div>
              </div>

              {loading && (
                <div className="results-stack">
                  {[1, 2].map((i) => (
                    <div key={i} className="skeleton" style={{ height: 220, borderRadius: 'var(--radius-lg)' }} />
                  ))}
                </div>
              )}

              {!loading && searched && results.length === 0 && (
                <div className="empty-state card">
                  <div className="empty-state__icon" aria-hidden>
                    ◌
                  </div>
                  <p>{t('noResults', { subcity })}</p>
                  <p className="text-muted mt-1" style={{ fontSize: '0.88rem' }}>
                    {t('noResultsHint')}
                  </p>
                </div>
              )}

              {!loading && results.length > 0 && (
                <div className="results-stack">
                  {results.map((property) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      locale={locale}
                      checkIn={checkIn}
                      checkOut={checkOut}
                    />
                  ))}
                </div>
              )}

              {!searched && !loading && (
                <div className="results-stack">
                  <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
                    <p className="text-muted">{t('searchPrompt')}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="map-panel" aria-label={t('mapLabel')}>
              <span className="map-panel__badge">{t('liveView')}</span>
              {MAP_PINS.map((pin, i) => (
                <span
                  key={i}
                  className="map-panel__pin"
                  style={{ top: pin.top, left: pin.left }}
                  aria-hidden
                />
              ))}
              <div className="map-panel__controls">
                <button type="button" aria-label="Zoom in">
                  +
                </button>
                <button type="button" aria-label="Zoom out">
                  −
                </button>
              </div>
            </div>
          </div>

          <section style={{ marginTop: '2.5rem' }}>
            <div className="section-head">
              <h2>{t('popularSearches')}</h2>
            </div>
            <div className="popular-grid">
              {POPULAR_AREAS.map((area) => (
                <button
                  key={area.name}
                  type="button"
                  className="popular-card"
                  onClick={() => searchArea(area.name)}
                >
                  <div className="popular-card__bg" aria-hidden />
                  <div>
                    <p className="popular-card__label">{area.name}</p>
                    <p className="popular-card__count">{t('hotelsInArea', { count: area.count })}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
