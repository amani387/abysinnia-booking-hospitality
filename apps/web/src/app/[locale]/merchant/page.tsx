'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { MerchantDashboard, MerchantPropertySummary } from '@ethiopia-booking/api-types';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';
import { clockTime } from '@/lib/guestFormat';

function etb(amount?: number) {
  return `${Math.round(amount ?? 0).toLocaleString('en-US')} ETB`;
}

function Msi({ name }: { name: string }) {
  return (
    <span className="msi" aria-hidden>
      {name}
    </span>
  );
}

export default function MerchantDashboardPage() {
  const t = useTranslations('merchant.dashboard');
  const tm = useTranslations('merchant.dashboard.ops');
  const tc = useTranslations('guest.checkout.methods');
  const { locale } = useParams<{ locale: string }>();
  const [dashboard, setDashboard] = useState<MerchantDashboard | null>(null);
  const [properties, setProperties] = useState<MerchantPropertySummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const load = () =>
      Promise.all([api.getMerchantDashboard(token), api.listMerchantProperties(token)])
        .then(([dash, props]) => {
          setDashboard(dash);
          setProperties(props);
          setUpdatedAt(new Date());
          setFailed(false);
        })
        .catch(() => setFailed(true));
    void load();
    // The floor and arrivals change through the day; keep the numbers fresh.
    const timer = window.setInterval(load, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const live = (properties ?? []).filter((p) => p.listingStatus === 'live');
  const floor = dashboard?.floorNow ?? { free: 0, held: 0, booked: 0, offline: 0 };
  const activeSpots = (floor.free ?? 0) + (floor.held ?? 0) + (floor.booked ?? 0);
  const liveOccupancy = activeSpots ? Math.round(((floor.booked ?? 0) / activeSpots) * 100) : 0;
  const arrivals = dashboard?.todayArrivals ?? [];
  const nextArrival = arrivals
    .map((a) => a.checkIn ?? '')
    .filter((iso) => Date.parse(iso) > Date.now())
    .sort()[0];
  const lastMonth = dashboard?.revenueLastMonth ?? 0;
  const change = lastMonth > 0 ? Math.round((((dashboard?.revenueMtd ?? 0) - lastMonth) / lastMonth) * 100) : null;
  const weeks = dashboard?.weeklyRevenue ?? [];
  const peak = Math.max(1, ...weeks.map((w) => w.amount ?? 0));
  const floorHref =
    properties?.length === 1 && properties[0]?.id
      ? `/${locale}/merchant/properties/${properties[0].id}/floor-plan`
      : `/${locale}/merchant/properties`;

  function downloadReport() {
    const rows = [
      ['Week starting', 'Confirmed revenue (ETB)'],
      ...weeks.map((w) => [w.weekStart ?? '', String(w.amount ?? 0)]),
      [],
      ['Revenue this month (ETB)', String(dashboard?.revenueMtd ?? 0)],
      ['Same days last month (ETB)', String(lastMonth)],
      ['Occupancy this month (%)', String(dashboard?.occupancyRate ?? 0)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `abyssinia-revenue-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <MerchantLayout breadcrumb={t('breadcrumb')}>
      {properties && <GettingStarted locale={locale} properties={properties} />}

      <div className="md-head">
        <div>
          <h1>{tm('title')}</h1>
          <p>
            {live.length ? tm('subtitle', { count: live.length, names: live.map((p) => p.name).join(', ') }) : tm('subtitleNone')}
          </p>
        </div>
        <span className="text-muted" style={{ fontSize: 12 }}>
          {updatedAt ? tm('updated', { time: updatedAt.toLocaleTimeString(locale === 'am' ? 'am-ET' : 'en-US', { hour: '2-digit', minute: '2-digit' }) }) : ''}
        </span>
      </div>

      {failed && (
        <div className="erp-note erp-note--warn" style={{ marginBottom: 16 }}>
          <div>
            <strong>{tm('loadError')}</strong>
          </div>
        </div>
      )}

      <div className="md-kpis">
        <div className="md-kpi">
          <div className="md-kpi__top">
            {tm('arrivals')}
            <Msi name="luggage" />
          </div>
          <strong>{dashboard ? arrivals.length : '—'}</strong>
          <p>{nextArrival ? tm('nextAt', { time: clockTime(nextArrival) }) : tm('noMoreToday')}</p>
        </div>
        <div className="md-kpi">
          <div className="md-kpi__top">
            {tm('liveOccupancy')}
            <Msi name="bed" />
          </div>
          <strong>
            {dashboard ? `${liveOccupancy}%` : '—'}
            <small>{tm('spotsTaken', { booked: floor.booked ?? 0, total: activeSpots })}</small>
          </strong>
          <div className="md-bar" aria-hidden>
            <span style={{ width: `${liveOccupancy}%` }} />
          </div>
          <p>{tm('monthOccupancy', { rate: dashboard?.occupancyRate ?? 0 })}</p>
        </div>
        <div className="md-kpi">
          <div className="md-kpi__top">
            {t('revenueMtd')}
            <Msi name="account_balance_wallet" />
          </div>
          <strong>{dashboard ? etb(dashboard.revenueMtd) : '—'}</strong>
          <p className={change == null ? '' : change >= 0 ? 'is-up' : 'is-down'}>
            {change == null ? tm('noLastMonth') : tm('vsLastMonth', { change: `${change >= 0 ? '+' : ''}${change}%` })}
          </p>
        </div>
        <div className="md-kpi">
          <div className="md-kpi__top">
            {t('totalBookings')}
            <Msi name="event_available" />
          </div>
          <strong>{dashboard ? dashboard.totalBookings : '—'}</strong>
          <p>
            {dashboard?.pendingActions
              ? tm('awaitingReview', { count: dashboard.pendingActions })
              : tm('allTime')}
          </p>
        </div>
      </div>

      <div className="md-grid">
        <section className="md-card">
          <div className="md-card__head">
            <div>
              <h2>{tm('todayTitle')}</h2>
              <p>{tm('todayHint')}</p>
            </div>
            <Link href={`/${locale}/merchant/bookings`}>{t('viewAll')}</Link>
          </div>
          {!dashboard ? (
            <div className="md-card__body">
              <div className="skeleton" style={{ height: 120 }} />
            </div>
          ) : arrivals.length === 0 ? (
            <p className="md-empty">{tm('noArrivals')}</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="md-table">
                <thead>
                  <tr>
                    <th>{t('guest')}</th>
                    <th>{tm('spot')}</th>
                    <th>{tm('time')}</th>
                    <th>{tm('payment')}</th>
                  </tr>
                </thead>
                <tbody>
                  {arrivals.map((row) => (
                    <tr key={row.bookingId}>
                      <td>
                        <strong>{row.guestName || '—'}</strong>
                        <div className="text-muted" style={{ fontSize: 12 }}>
                          {row.refNumber}
                        </div>
                      </td>
                      <td>
                        {row.roomName}
                        <div className="text-muted" style={{ fontSize: 12 }}>
                          {row.propertyName}
                        </div>
                      </td>
                      <td>{row.checkIn ? clockTime(row.checkIn) : '—'}</td>
                      <td>
                        <span className="md-pill">
                          <Msi name="check_circle" />
                          {row.paymentMethod
                            ? tm('paidVia', { method: tc(row.paymentMethod as 'telebirr') })
                            : tm('paid')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="md-card">
          <div className="md-card__head">
            <div>
              <h2>{tm('floorTitle')}</h2>
              <p>{tm('floorHint')}</p>
            </div>
            <span className="text-muted" style={{ fontSize: 12 }}>
              {tm('spotsTotal', { count: activeSpots + (floor.offline ?? 0) })}
            </span>
          </div>
          <div className="md-card__body">
            <div className="md-floor">
              <div className="is-free">
                <Msi name="check_circle" />
                {tm('free')}
                <b>{floor.free}</b>
              </div>
              <div className="is-held">
                <Msi name="schedule" />
                {tm('held')}
                <b>{floor.held}</b>
              </div>
              <div className="is-booked">
                <Msi name="lock" />
                {tm('booked')}
                <b>{floor.booked}</b>
              </div>
              <div className="is-off">
                <Msi name="construction" />
                {tm('offline')}
                <b>{floor.offline}</b>
              </div>
            </div>
            <Link href={floorHref} className="md-btn">
              <Msi name="map" />
              {tm('manageFloor')}
            </Link>
            <Link href={floorHref} className="md-btn md-btn--ghost">
              <Msi name="block" />
              {tm('blockSpot')}
            </Link>
          </div>
        </section>
      </div>

      <section className="md-card">
        <div className="md-card__head">
          <div>
            <h2>{tm('trendTitle')}</h2>
            <p>{tm('trendHint')}</p>
          </div>
          <button type="button" className="md-btn md-btn--ghost" style={{ padding: '0 14px' }} onClick={downloadReport} disabled={!dashboard}>
            <Msi name="download" />
            {t('downloadReport')}
          </button>
        </div>
        <div className="md-chart" role="img" aria-label={tm('trendTitle')}>
          {weeks.map((w, i) => (
            <div key={w.weekStart} className={`md-chart__col${i === weeks.length - 1 ? ' is-now' : ''}`}>
              {etb(w.amount)}
              <span className="md-chart__bar" style={{ height: `${Math.round(((w.amount ?? 0) / peak) * 75)}%` }} />
            </div>
          ))}
        </div>
        <div className="md-chart__labels">
          {weeks.map((w, i) => (
            <span key={w.weekStart} className={i === weeks.length - 1 ? 'is-now' : ''}>
              {i === weeks.length - 1
                ? tm('thisWeek')
                : new Date(`${w.weekStart}T12:00:00`).toLocaleDateString(locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric' })}
            </span>
          ))}
        </div>
      </section>
    </MerchantLayout>
  );
}

/** Approved merchant's path to a live listing, ticked off from what already exists. */
function GettingStarted({ locale, properties }: { locale: string; properties: MerchantPropertySummary[] }) {
  const t = useTranslations('merchant.dashboard.start');
  const sentBack = properties.filter((p) => p.listingStatus === 'changes_requested');
  const live = properties.some((p) => p.listingStatus === 'live');
  if (live && sentBack.length === 0) return null;

  const first = sentBack[0] ?? properties[0];
  const hasProperty = properties.length > 0;
  const hasSpots = properties.some((p) => (p.roomCount ?? 0) > 0);
  const submitted = properties.some((p) => p.listingStatus === 'pending' || p.listingStatus === 'live');
  const steps = [
    { key: 'approved', done: true, href: undefined },
    { key: 'property', done: hasProperty, href: `/${locale}/merchant/properties/new` },
    {
      key: 'floor',
      done: hasSpots,
      href: first?.id ? `/${locale}/merchant/properties/${first.id}/floor-plan` : undefined,
    },
    {
      key: 'submit',
      done: submitted,
      href: first?.id ? `/${locale}/merchant/properties/new?id=${first.id}` : undefined,
    },
    { key: 'live', done: live, href: undefined },
  ];
  const next = steps.find((s) => !s.done);

  return (
    <section className="erp-panel" style={{ marginBottom: 16 }}>
      <div className="erp-panel__head">
        <h2>{t('title')}</h2>
        <span className="text-muted">{t('progress', { done: steps.filter((s) => s.done).length, total: steps.length })}</span>
      </div>
      {sentBack.map((p) => (
        <div key={p.id} className="erp-section">
          <div className="erp-note erp-note--warn">
            <div>
              <strong>{t('changesRequested', { name: p.name ?? '' })}</strong>
              <p>{p.reviewNote}</p>
              <p>
                <Link href={`/${locale}/merchant/properties/${p.id}/floor-plan`}>{t('fixFloor')}</Link>
                {' · '}
                <Link href={`/${locale}/merchant/properties/new?id=${p.id}`}>{t('fixDetails')}</Link>
              </p>
            </div>
          </div>
        </div>
      ))}
      <ol className="erp-steps" style={{ margin: 0, border: 0, borderRadius: 0 }}>
        {steps.map((step, i) => (
          <li key={step.key} className={step.done ? 'is-done' : step === next ? 'is-on' : ''}>
            <span>{step.done ? '✓' : i + 1}</span>
            <div>
              {step === next && step.href ? <Link href={step.href}>{t(`steps.${step.key}`)} →</Link> : t(`steps.${step.key}`)}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
