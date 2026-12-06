'use client';

import type { BookingSummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { GuestChrome } from '@/components/GuestChrome';
import { BACK_ONLINE } from '@/components/system/OfflineBanner';
import { EmptyState, Icon, VerifiedBadge } from '@/components/guest/ui';
import { api, getToken } from '@/lib/api-client';
import { bookingRef, clockTime, directionsUrl, ecRange, etb, formatRange, freeCancellationUntil, photoFor } from '@/lib/guestFormat';

type Tab = 'upcoming' | 'past' | 'cancelled';
const TABS: Tab[] = ['upcoming', 'past', 'cancelled'];

export default function BookingsPage() {
  const t = useTranslations('guest.bookings');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [lists, setLists] = useState<Record<Tab, BookingSummary[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const load = useCallback(() => {
    const token = getToken();
    if (!token) {
      router.replace(`/${locale}/login`);
      return;
    }
    const cacheKey = `ab.bookings.${token.slice(-12)}`;
    Promise.all(TABS.map((key) => api.listBookings(token, key)))
      .then(([upcoming, past, cancelled]) => {
        const next = { upcoming: [...upcoming].reverse(), past, cancelled };
        setLists(next);
        setFailed(false);
        setCachedAt(null);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ at: new Date().toISOString(), lists: next }));
        } catch {
          /* storage full or disabled: offline copy is a nice-to-have */
        }
        // Land on the first tab that has something in it.
        if (!upcoming.length && past.length) setTab('past');
      })
      .catch(() => {
        // Offline (or the API is down): show the last copy we saved, read-only.
        try {
          const saved = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as { at: string; lists: Record<Tab, BookingSummary[]> } | null;
          if (saved?.lists) {
            setLists(saved.lists);
            setCachedAt(saved.at);
            return;
          }
        } catch {
          /* ignore a corrupt cache */
        }
        setFailed(true);
      });
  }, [locale, router]);

  useEffect(() => {
    load();
    window.addEventListener(BACK_ONLINE, load);
    return () => window.removeEventListener(BACK_ONLINE, load);
  }, [load]);

  const list = lists?.[tab] ?? [];
  const pastList = lists?.past ?? [];

  const minutesAgo = cachedAt ? Math.max(1, Math.round((Date.now() - new Date(cachedAt).getTime()) / 60000)) : 0;
  const nothingAtAll = !!lists && !lists.upcoming.length && !lists.past.length && !lists.cancelled.length;

  return (
    <GuestChrome offlineText={t('offlineBanner')}>
      <div className="g-wrap">
        <div className="g-pagehead">
          <div>
            {cachedAt && (
              <div className="sys-cached">
                {t('cachedLabel')}
                <span>
                  <Icon name="cloud_done" />
                  {t('lastSynced', { minutes: minutesAgo })}
                </span>
              </div>
            )}
            <h1>{t('title')}</h1>
            <p>{t('subtitle')}</p>
          </div>
          <div className="g-tabs" role="tablist">
            {TABS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? 'is-on' : ''}
                onClick={() => setTab(key)}
              >
                {t(key)}
                {lists && ` (${lists[key].length})`}
              </button>
            ))}
          </div>
        </div>

        {failed ? (
          <EmptyState icon="wifi_off" title={t('loadError')} />
        ) : !lists ? (
          <div className="g-bgrid">
            {[0, 1].map((i) => (
              <div key={i} className="g-skel" style={{ height: 380 }} />
            ))}
          </div>
        ) : nothingAtAll ? (
          <div className="g-empty2">
            <section className="g-card g-empty2__card">
              <div className="g-empty2__top">
                <span className="g-pill g-pill--held">{t('upcoming')}</span>
                <small>{t('activeCount', { count: 0 })}</small>
              </div>
              <span className="g-empty2__icon">
                <Icon name="calendar_month" />
              </span>
              <h3>{t('emptyUpcomingTitle')}</h3>
              <p>{t('emptyUpcomingBody')}</p>
              <Link href={`/${locale}`} className="g-btn g-btn--lg">
                {t('discover')}
                <Icon name="arrow_forward" />
              </Link>
              <div className="g-empty2__foot">
                <Icon name="verified_user" />
                {t('emptyUpcomingFoot')}
              </div>
            </section>
            <section className="g-card g-empty2__card is-quiet">
              <div className="g-empty2__top">
                <span className="g-pill g-pill--booked">{t('past')}</span>
                <small>{t('completedCount', { count: 0 })}</small>
              </div>
              <span className="g-empty2__icon">
                <Icon name="receipt_long" />
              </span>
              <h3>{t('emptyPastTitle')}</h3>
              <p>{t('emptyPastBody')}</p>
              <Link href={`/${locale}#venues`} className="g-btn g-btn--ghost g-btn--lg">
                {t('browsePopular')}
              </Link>
              <div className="g-empty2__foot">
                <Icon name="description" />
                {t('emptyPastFoot')}
              </div>
            </section>
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            icon={tab === 'cancelled' ? 'event_busy' : tab === 'past' ? 'history' : 'luggage'}
            title={t(tab === 'upcoming' ? 'emptyUpcomingTitle' : tab === 'past' ? 'emptyPastTitle' : 'emptyCancelledTitle')}
            body={t(tab === 'upcoming' ? 'emptyUpcomingBody' : tab === 'past' ? 'emptyPastBody' : 'emptyCancelledBody')}
            action={
              <Link href={`/${locale}`} className="g-btn">
                {t('browse')}
              </Link>
            }
          />
        ) : tab === 'upcoming' ? (
          <div className="g-bgrid">
            {list.map((b) => (
              <UpcomingCard key={b.bookingId} booking={b} locale={locale} />
            ))}
          </div>
        ) : (
          <section className="g-card g-card__body">
            {list.map((b) => (
              <CompactRow key={b.bookingId} booking={b} locale={locale} cancelled={tab === 'cancelled'} />
            ))}
          </section>
        )}

        {tab === 'upcoming' && pastList.length > 0 && (
          <section className="g-card g-card__body g-past">
            <div className="g-section-head" style={{ marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>{t('pastTitle')}</h2>
              <button type="button" className="g-btn g-btn--link" onClick={() => setTab('past')}>
                {t('past')} ({pastList.length})
                <Icon name="chevron_right" />
              </button>
            </div>
            {pastList.slice(0, 3).map((b) => (
              <CompactRow key={b.bookingId} booking={b} locale={locale} />
            ))}
          </section>
        )}
      </div>
    </GuestChrome>
  );
}

function UpcomingCard({ booking: b, locale }: { booking: BookingSummary; locale: string }) {
  const t = useTranslations('guest.bookings');
  const tv = useTranslations('guest.venue');
  const kind = b.category === 'dine' ? 'dine' : 'stay';
  const checkIn = b.checkIn ?? '';
  const checkOut = b.checkOut ?? checkIn;
  const started = Date.parse(checkIn) <= Date.now();
  const freeUntil = freeCancellationUntil(checkIn, b.cancellationPolicy);
  const href = `/${locale}/bookings/${b.bookingId}`;

  return (
    <article className="g-card g-bcard">
      <Link href={href} className="g-bcard__photo" style={{ backgroundImage: `url(${photoFor(b.thumbnailUrl, kind)})` }}>
        <VerifiedBadge float label={tv('verified')} />
        <span className="g-pill g-pill--ok g-bcard__status">
          <Icon name="check_circle" />
          {b.amount ? t('confirmedPaid', { amount: etb(b.amount) }) : t('started')}
        </span>
      </Link>
      <div className="g-bcard__body">
        <div className="g-bcard__title">
          <div>
            <small>
              {t(kind)} · {b.roomName}
            </small>
            <h3>
              <Link href={href}>{b.propertyName}</Link>
            </h3>
          </div>
          <span className="g-refchip">#{bookingRef(b.bookingId)}</span>
        </div>
        <div className="g-datebar">
          <Icon name={kind === 'stay' ? 'calendar_month' : 'schedule'} />
          <strong>{formatRange(checkIn, kind === 'stay' ? checkOut : checkIn, locale)}</strong>
          <i>/</i>
          <span>{kind === 'stay' ? ecRange(checkIn, checkOut, locale) : clockTime(checkIn)}</span>
        </div>
        <div className="g-bcard__buttons">
          <a
            className="g-btn"
            href={directionsUrl(b.propertyName, b.subcity)}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="directions" />
            {t('directions')}
          </a>
          <Link className="g-btn g-btn--ghost" href={href}>
            <Icon name="receipt_long" />
            {t('details')}
          </Link>
        </div>
      </div>
      <div className="g-bcard__foot">
        <span>
          <Icon name={started ? 'hotel' : 'event_available'} />
          {started
            ? t('started')
            : freeUntil
              ? t('freeUntil', {
                  date: freeUntil.toLocaleDateString(locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric' }),
                })
              : t('noRefund')}
        </span>
        <span>{b.subcity}</span>
      </div>
    </article>
  );
}

function CompactRow({ booking: b, locale, cancelled }: { booking: BookingSummary; locale: string; cancelled?: boolean }) {
  const t = useTranslations('guest.bookings');
  const kind = b.category === 'dine' ? 'dine' : 'stay';
  const checkIn = b.checkIn ?? '';
  return (
    <Link href={`/${locale}/bookings/${b.bookingId}`} className="g-past__row">
      <span className="g-past__thumb" style={{ backgroundImage: `url(${photoFor(b.thumbnailUrl, kind)})` }} />
      <span>
        <strong>{b.propertyName}</strong>
        <small>
          {formatRange(checkIn, kind === 'stay' ? (b.checkOut ?? checkIn) : checkIn, locale)} · {b.roomName}
          {b.amount ? ` · ${etb(b.amount)}` : ''}
        </small>
      </span>
      <span className={`g-pill ${cancelled ? 'g-pill--danger' : 'g-pill--muted'}`}>
        {cancelled ? t('cancelledPill') : t('completed')}
      </span>
    </Link>
  );
}
