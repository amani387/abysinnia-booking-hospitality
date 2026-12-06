'use client';

import type { PropertySummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GuestChrome } from '@/components/GuestChrome';
import { EmptyState, Icon, VerifiedBadge } from '@/components/guest/ui';
import { NoSpotsCard } from '@/components/guest/NoSpots';
import { HomeGridSkeleton } from '@/components/system/Skeletons';
import { api, defaultCheckInDate, defaultCheckOutDate } from '@/lib/api-client';
import { formatEthiopian } from '@/lib/ethiopianDate';
import { photoFor } from '@/lib/guestFormat';
import './guest/landing.css';

export const SUBCITIES = [
  'Bole',
  'Kirkos',
  'Yeka',
  'Arada',
  'Lideta',
  'Addis Ketema',
  'Kolfe Keranio',
  'Nifas Silk-Lafto',
  'Gulele',
  'Akaky Kaliti',
  'Lemi Kura',
] as const;

/** Browse tiles: the sub-city we search, the neighbourhood guests know it by, and its photo. */
const AREA_TILES = [
  { subcity: 'Bole', hood: 'Bole', photo: 'area-bole' },
  { subcity: 'Kirkos', hood: 'Kazanchis', photo: 'area-kirkos' },
  { subcity: 'Arada', hood: 'Piassa', photo: 'area-arada' },
  { subcity: 'Nifas Silk-Lafto', hood: 'Old Airport', photo: 'area-nifas' },
  { subcity: 'Kolfe Keranio', hood: 'Sarbet', photo: 'area-kolfe' },
  { subcity: 'Yeka', hood: 'CMC', photo: 'area-yeka' },
] as const;

type Category = 'stay' | 'dine';
type Query = { category?: Category; subcity?: string; nearby?: string[] };

const PRICE_CAP = 3000;
const FAQ = ['hold', 'cancel', 'payments', 'vat', 'verified'] as const;

function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** A native date picker shown as "Dec 12, 2026 (Tahsas 3, 2019 EC)". */
function DateBox({
  id,
  label,
  value,
  min,
  onChange,
  locale,
}: {
  id: string;
  label: string;
  value: string;
  min: string;
  onChange: (v: string) => void;
  locale: string;
}) {
  const shown = `${new Date(`${value}T12:00:00`).toLocaleDateString(locale === 'am' ? 'am-ET' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })} (${formatEthiopian(value, locale)})`;
  return (
    <div className="lp-field">
      <label htmlFor={id}>{label}</label>
      <div className="lp-box lp-box--date">
        <span>{shown}</span>
        <input id={id} type="date" value={value} min={min} onChange={(e) => e.target.value && onChange(e.target.value)} />
      </div>
    </div>
  );
}

export function GuestLanding() {
  const t = useTranslations('guest.home');
  const tl = useTranslations('guest.landing');
  const tv = useTranslations('guest.venue');
  const { locale } = useParams<{ locale: string }>();
  const resultsRef = useRef<HTMLElement>(null);
  const searchParams = useSearchParams();

  // Search form
  const [category, setCategory] = useState<Category>('stay');
  const [subcity, setSubcity] = useState('');
  const [checkIn, setCheckIn] = useState(defaultCheckInDate);
  const [checkOut, setCheckOut] = useState(defaultCheckOutDate);
  const [guests, setGuests] = useState(2);
  const [dateError, setDateError] = useState('');

  // What the list shows: everything live until the guest searches.
  const [query, setQuery] = useState<Query>({});
  const [availableNow, setAvailableNow] = useState(true);
  const [underCap, setUnderCap] = useState(false);
  const [topRated, setTopRated] = useState(false);
  const [results, setResults] = useState<PropertySummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [allLive, setAllLive] = useState<PropertySummary[]>([]);

  // Header "Stays" / "Dining" links: ?category=…
  const requested = searchParams.get('category');
  useEffect(() => {
    if (requested === 'stay' || requested === 'dine') {
      setCategory(requested);
      setQuery({ category: requested });
      window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }
  }, [requested]);

  useEffect(() => {
    // Venue counts per sub-city for the browse tiles.
    api
      .searchProperties({})
      .then(setAllLive)
      .catch(() => setAllLive([]));
  }, []);

  const load = useCallback(() => {
    setResults(null);
    setLoadError(false);
    const params: Record<string, string> = {};
    if (query.category) params.category = query.category;
    if (availableNow) {
      params.checkIn = checkIn;
      params.checkOut = query.category === 'dine' ? nextDay(checkIn) : checkOut;
    }
    const areas = query.nearby?.length ? query.nearby : [query.subcity];
    Promise.all(areas.map((sc) => api.searchProperties(sc ? { ...params, subcity: sc } : params)))
      .then((lists) => {
        const seen = new Set<string>();
        setResults(
          lists.flat().filter((p) => {
            const k = p.id ?? p.name ?? '';
            return !seen.has(k) && !!seen.add(k);
          }),
        );
      })
      .catch(() => setLoadError(true));
    // Dates are applied when the guest searches, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, availableNow]);

  useEffect(() => {
    load();
  }, [load]);

  function runSearch(next: Query) {
    setAvailableNow(true);
    setQuery(next);
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function onSearch(event: FormEvent) {
    event.preventDefault();
    if (category === 'stay' && checkOut <= checkIn) {
      setDateError(t('dateError'));
      return;
    }
    setDateError('');
    runSearch({ category, subcity: subcity || undefined });
  }

  const shown = useMemo(
    () => (results ?? []).filter((p) => (!underCap || (p.priceFrom ?? 0) <= PRICE_CAP) && (!topRated || (p.rating ?? 0) >= 4.5)),
    [results, underCap, topRated],
  );
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allLive) {
      const key = SUBCITIES.find((s) => p.subcity?.toLowerCase().includes(s.toLowerCase()));
      if (key) map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [allLive]);

  const searched = !!query.category || !!query.subcity || !!query.nearby;
  const area = query.nearby?.join(' & ') || query.subcity || t('anyArea');
  const stayOut = query.category === 'dine' ? nextDay(checkIn) : checkOut;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <GuestChrome>
      <div className="g-wrap lp">
        <section className="lp-hero">
          <div>
            <span className="lp-live">
              <span aria-hidden />
              {tl('liveChip', { count: SUBCITIES.length })}
            </span>
            <h1>{tl('title')}</h1>
            <p>{tl('subtitle')}</p>
          </div>
          <img src="/brand/hero.jpg" alt={tl('heroAlt')} className="lp-hero__img" />
        </section>

        <form className="lp-search" onSubmit={onSearch} aria-label={t('search')}>
          <div className="lp-seg" role="tablist">
            {(['stay', 'dine'] as const).map((kind) => (
              <button key={kind} type="button" role="tab" aria-selected={category === kind} onClick={() => setCategory(kind)}>
                <Icon name={kind === 'stay' ? 'bed' : 'restaurant'} />
                {t(kind)}
              </button>
            ))}
          </div>
          <div className={`lp-search__row${category === 'dine' ? ' is-dine' : ''}`}>
            <div className="lp-field">
              <label htmlFor="lp-subcity">{t('subcity')}</label>
              <div className="lp-box">
                <select id="lp-subcity" value={subcity} onChange={(e) => setSubcity(e.target.value)}>
                  <option value="">{t('anyArea')}</option>
                  {SUBCITIES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <Icon name="expand_more" />
              </div>
            </div>
            <DateBox
              id="lp-in"
              label={category === 'stay' ? tl('checkIn') : t('date')}
              value={checkIn}
              min={today}
              locale={locale}
              onChange={(v) => {
                setCheckIn(v);
                if (checkOut <= v) setCheckOut(nextDay(v));
              }}
            />
            {category === 'stay' && (
              <DateBox id="lp-out" label={tl('checkOut')} value={checkOut} min={nextDay(checkIn)} locale={locale} onChange={setCheckOut} />
            )}
            <div className="lp-field">
              <span className="lp-label">{category === 'stay' ? t('guests') : tl('party')}</span>
              <div className="lp-stepper">
                <button type="button" onClick={() => setGuests((g) => Math.max(1, g - 1))} aria-label={tl('fewer')} disabled={guests <= 1}>
                  <Icon name="remove" />
                </button>
                <span aria-live="polite">{t('guestCount', { count: guests })}</span>
                <button type="button" onClick={() => setGuests((g) => Math.min(20, g + 1))} aria-label={tl('more')}>
                  <Icon name="add" />
                </button>
              </div>
            </div>
            <button type="submit" className="g-btn lp-search__go">
              {t('search')}
            </button>
          </div>
          {dateError && (
            <p className="lp-error" role="alert">
              {dateError}
            </p>
          )}
          <div className="lp-quick">
            <span>{tl('quick')}</span>
            <button type="button" className={availableNow ? 'is-on' : ''} aria-pressed={availableNow} onClick={() => setAvailableNow((on) => !on)}>
              {t('availableNow')}
            </button>
            <button type="button" className={topRated ? 'is-on' : ''} aria-pressed={topRated} onClick={() => setTopRated((on) => !on)}>
              4.5+
            </button>
            <button type="button" className={underCap ? 'is-on' : ''} aria-pressed={underCap} onClick={() => setUnderCap((on) => !on)}>
              {tl('under', { amount: PRICE_CAP.toLocaleString('en-US') })}
            </button>
          </div>
        </form>
      </div>

      <section className="lp-trust" aria-label={tl('trustLabel')}>
        <div className="g-wrap lp-trust__inner">
          {(['verified', 'maps', 'pricing', 'payments'] as const).map((k, i) => (
            <div key={k}>
              <span className={`lp-trust__icon lp-trust__icon--${k}`}>
                <Icon name={['verified_user', 'map', 'receipt_long', 'account_balance_wallet'][i]!} />
              </span>
              <span>
                <strong>{tl(`trust.${k}.title`)}</strong>
                <small>{tl(`trust.${k}.body`)}</small>
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="g-wrap lp">
        <section ref={resultsRef} className="lp-section" aria-live="polite" id="venues">
          <div className="lp-head">
            <div>
              <p className="lp-eyebrow">{searched ? tl('resultsEyebrow') : tl('liveEyebrow')}</p>
              <h2>
                {searched ? t('resultsTitle', { kind: query.category ?? 'stay', area }) : tl('liveTitle')}
                {searched && results && <span className="g-count">{t('venues', { count: shown.length })}</span>}
              </h2>
            </div>
            {searched ? (
              <button type="button" className="lp-more" onClick={() => setQuery({})}>
                {t('clear')}
                <Icon name="arrow_forward" />
              </button>
            ) : (
              <button
                type="button"
                className="lp-more"
                onClick={() => {
                  setAvailableNow(false);
                  setTopRated(false);
                  setUnderCap(false);
                }}
              >
                {tl('viewAll')}
                <Icon name="arrow_forward" />
              </button>
            )}
          </div>

          {loadError ? (
            <EmptyState
              icon="wifi_off"
              title={t('loadError')}
              action={
                <button type="button" className="g-btn g-btn--ghost" onClick={load}>
                  {t('retry')}
                </button>
              }
            />
          ) : !results ? (
            <HomeGridSkeleton label={t('loading')} />
          ) : shown.length === 0 && query.subcity && !query.nearby ? (
            <NoSpotsCard
              kind={query.category ?? 'stay'}
              subcity={query.subcity}
              checkIn={checkIn}
              checkOut={stayOut}
              guests={guests}
              onNearby={(nearby) => setQuery({ ...query, nearby })}
              onShift={() => {
                setCheckIn(nextDay(checkIn));
                setCheckOut(nextDay(checkOut));
                setQuery({ ...query });
              }}
            />
          ) : shown.length === 0 ? (
            searched || availableNow || underCap || topRated ? (
              <EmptyState icon="event_busy" title={t('emptyTitle')} body={t('emptyBody')} />
            ) : (
              <EmptyState icon="storefront" title={t('noneLiveTitle')} body={t('noneLiveBody')} />
            )
          ) : (
            <div className="lp-grid">
              {shown.map((p) => {
                const kind = p.category === 'dine' ? 'dine' : 'stay';
                const href = `/${locale}/properties/${p.id}?checkIn=${checkIn}&checkOut=${kind === 'dine' ? nextDay(checkIn) : stayOut}&guests=${guests}`;
                return (
                  <article key={p.id} className="lp-card">
                    <Link href={href} className="lp-card__photo" style={{ backgroundImage: `url(${photoFor(p.thumbnailUrl, kind)})` }} aria-label={p.name}>
                      <VerifiedBadge float label={tv('verified')} />
                    </Link>
                    <div className="lp-card__body">
                      <div className="lp-card__title">
                        <h3>
                          <Link href={href}>{p.name}</Link>
                        </h3>
                        {p.rating ? (
                          <span className="lp-rating">
                            <Icon name="star" />
                            {p.rating.toFixed(1)}
                          </span>
                        ) : (
                          <span className="lp-new">{t('new')}</span>
                        )}
                      </div>
                      <p className="lp-card__area">
                        {p.subcity} · {tl(kind === 'dine' ? 'restaurant' : 'stayType')}
                      </p>
                      {p.freeSpots != null && (
                        <div className="lp-pills">
                          <span className="lp-pill lp-pill--free">
                            <Icon name="check_circle" />
                            {t('spotsFree', { kind, count: p.freeSpots })}
                          </span>
                          {!!p.heldSpots && (
                            <span className="lp-pill lp-pill--held">
                              <Icon name="schedule" />
                              {tl('held', { count: p.heldSpots })}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="lp-card__foot">
                        <p>
                          <strong>ETB {(p.priceFrom ?? 0).toLocaleString('en-US')}</strong>
                          <small>{kind === 'dine' ? tl('perDeposit') : tl('perNight')}</small>
                        </p>
                        <Link href={href} className="g-btn g-btn--sm">
                          {t('reserve')}
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="lp-band" id="how-it-works">
        <div className="g-wrap">
          <p className="lp-eyebrow">{tl('howEyebrow')}</p>
          <h2 className="lp-h2">{tl('howTitle')}</h2>
          <ol className="lp-steps">
            {(['pick', 'hold', 'pay'] as const).map((k, i) => (
              <li key={k}>
                <span className="lp-steps__num">{i + 1}</span>
                <h3>{tl(`how.${k}.title`)}</h3>
                <p>{tl(`how.${k}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="g-wrap lp">
        <section className="lp-section">
          <p className="lp-eyebrow">{tl('areasEyebrow')}</p>
          <h2 className="lp-h2">{tl('areasTitle')}</h2>
          <div className="lp-areas">
            {AREA_TILES.map((a) => (
              <button
                key={a.subcity}
                type="button"
                className="lp-area"
                style={{ backgroundImage: `url(/brand/${a.photo}.jpg)` }}
                onClick={() => {
                  setSubcity(a.subcity);
                  runSearch({ category: query.category, subcity: a.subcity });
                }}
              >
                <strong>{a.hood}</strong>
                <small>
                  {a.hood !== a.subcity ? `${a.subcity} · ` : ''}
                  {t('venues', { count: counts.get(a.subcity) ?? 0 })}
                </small>
              </button>
            ))}
          </div>
        </section>

        <section className="lp-merchant" id="list-your-property">
          <div>
            <p className="lp-eyebrow">{tl('mEyebrow')}</p>
            <h2>{tl('mTitle')}</h2>
            <p>{tl('mBody')}</p>
            <div className="lp-merchant__actions">
              <Link href={`/${locale}/register?portal=merchant`} className="g-btn">
                {tl('mCta')}
              </Link>
              <a href="#how-it-works" className="g-btn g-btn--ghost">
                {tl('mMore')}
              </a>
            </div>
          </div>
          <ol className="lp-msteps">
            {(['register', 'verify', 'draw', 'live'] as const).map((k, i) => (
              <li key={k}>
                <small>{tl('step', { n: String(i + 1).padStart(2, '0') })}</small>
                <strong>{tl(`mSteps.${k}.title`)}</strong>
                <span>{tl(`mSteps.${k}.body`)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-faq" aria-labelledby="lp-faq-title">
          <p className="lp-eyebrow">{tl('faqEyebrow')}</p>
          <h2 id="lp-faq-title">{tl('faqTitle')}</h2>
          {FAQ.map((k, i) => (
            <details key={k} open={i === 0}>
              <summary>
                {tl(`faq.${k}.q`)}
                <Icon name="expand_more" />
              </summary>
              <p>{tl(`faq.${k}.a`)}</p>
            </details>
          ))}
        </section>
      </div>
    </GuestChrome>
  );
}
