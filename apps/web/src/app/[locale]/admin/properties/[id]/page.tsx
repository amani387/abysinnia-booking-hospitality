'use client';

import type { MerchantPropertyDetail, ReviewEvent, RoomStatus } from '@ethiopia-booking/api-types';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminLayout, notifyReviewChanged } from '@/components/admin/AdminLayout';
import { HistoryList, LISTING_SLA_HOURS, RejectModal, Skeleton, bothDates, slaFor, stampLine } from '@/components/admin/adminUi';
import { amenityGroups, areaCards, automatedChecks, priceRows, summarize, type AreaCard } from '@/components/admin/listingReview';
import { FEATURE_ICONS, reviewBuilders } from '@/components/floor/builderModel';
import { Icon } from '@/components/guest/ui';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';
const money = (n: number) => Math.round(n).toLocaleString('en-US');
import '@/components/dine/dine-floor.css';

const IsometricFloor = dynamic(() => import('@/components/dine/IsometricFloor').then((m) => m.IsometricFloor), { ssr: false });

type Tab = 'map' | 'photos' | 'pricing';
const CHECKS = ['layout', 'pricing', 'capacity', 'amenities'] as const;

export default function AdminListingReviewPage() {
  const t = useTranslations('admin.listing');
  const tl = useTranslations('admin.listings');
  const { locale, id } = useParams<{ locale: string; id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<MerchantPropertyDetail | null>(null);
  const [error, setError] = useState('');
  const [queue, setQueue] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('map');
  const [floor, setFloor] = useState(0);
  const [view, setView] = useState<'2d' | '3d'>('2d');
  const [compareLive, setCompareLive] = useState(false);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [photoMarks, setPhotoMarks] = useState<Record<number, 'ok' | 'flag'>>({});
  const [rejecting, setRejecting] = useState(false);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState('');
  const reasons = t.raw('reasons') as string[];
  const togglePhoto = (i: number, value: 'ok' | 'flag') =>
    setPhotoMarks((m) => {
      const next = { ...m };
      if (next[i] === value) delete next[i];
      else next[i] = value;
      return next;
    });

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setError('');
    try {
      const [d, pending] = await Promise.all([api.getAdminProperty(id, token), api.listAdminProperties(token, 'pending').catch(() => [])]);
      setDetail(d);
      setQueue([...pending].sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? '')).map((r) => r.id!).filter(Boolean));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    setDetail(null);
    setChecks({});
    setReason('');
    setNotes('');
    setPhotoMarks({});
    setFloor(0);
    setCompareLive(false);
    void load();
  }, [load]);

  const model = useMemo(() => (detail ? reviewBuilders(detail, t('groundFloor')) : null), [detail, t]);
  const proposed = model?.proposed;
  const live = model?.live ?? null;
  const pending = !!detail?.submittedForReview;
  const isVersion = !!detail?.isApproved && !!detail?.draft;
  const version = detail?.draft?.version ?? detail?.floorPlans?.[0]?.version ?? 1;
  const liveVersion = detail?.floorPlans?.[0]?.version ?? 1;
  const images = detail?.images ?? [];
  const cards = useMemo(() => (proposed ? areaCards(proposed, compareLive ? live : null, floor, compareLive) : []), [proposed, live, floor, compareLive]);
  const diffCards = useMemo(() => (proposed && live ? areaCards(proposed, live, floor, true) : []), [proposed, live, floor]);
  const statusFor = (card: AreaCard) => (isVersion ? (diffCards.find((c) => c.key === card.key)?.status ?? card.status) : card.status);
  const auto = useMemo(() => (proposed ? automatedChecks(proposed, images.length) : []), [proposed, images.length]);
  const prices = useMemo(() => (proposed ? priceRows(proposed, live) : []), [proposed, live]);
  const amenities = useMemo(() => (proposed ? amenityGroups(proposed) : null), [proposed]);
  const floorSpots = (proposed?.spots ?? []).filter((s) => (s.layout.floor ?? 0) === floor);
  const allChecked = CHECKS.every((c) => checks[c]);
  const at = queue.indexOf(id);
  const prevId = at > 0 ? queue[at - 1] : undefined;
  const nextId = at >= 0 ? queue[at + 1] : queue[0] !== id ? queue[0] : undefined;
  const go = (target?: string) => target && router.push(`/${locale}/admin/properties/${target}`);
  const submitted = bothDates(detail?.submittedAt, locale);
  const sla = slaFor(detail?.submittedAt, pending, LISTING_SLA_HOURS);
  const floors = proposed?.floors ?? [];
  const title = `${detail?.name ?? ''}${floors.length ? ` · ${floors.length > 2 ? t('floorsCount', { count: floors.length }) : floors.join(' & ')}` : ''}`;

  const history: ReviewEvent[] = useMemo(() => {
    if (detail?.history?.length) return detail.history;
    const list: ReviewEvent[] = [];
    if (detail?.submittedAt) list.push({ at: detail.submittedAt, action: 'submitted', by: detail.ownerName, version });
    return list;
  }, [detail, version]);

  async function approve() {
    const token = getToken();
    if (!token || !detail?.id) return;
    setActing(true);
    setActionError('');
    try {
      await api.approveProperty(detail.id, token, notes);
      notifyReviewChanged();
      notifyMerchantChanged();
      const after = queue.filter((q) => q !== id);
      if (after.length) go(after[Math.min(Math.max(at, 0), after.length - 1)]);
      else router.push(`/${locale}/admin/properties`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('actionFailed'));
      void load();
    } finally {
      setActing(false);
    }
  }

  async function sendBack(text: string) {
    const token = getToken();
    if (!token || !detail?.id) return;
    setActing(true);
    setActionError('');
    try {
      await api.rejectProperty(detail.id, text, token);
      setRejecting(false);
      notifyReviewChanged();
      notifyMerchantChanged();
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('actionFailed'));
    } finally {
      setActing(false);
    }
  }

  return (
    <AdminLayout
      crumbIcon="map"
      crumbs={[
        { label: tl('title'), href: `/${locale}/admin/properties` },
        { label: detail ? `${detail.name}${pending ? ` (${t('versionDraft', { version })})` : ''}` : '…' },
      ]}
      actions={
        <>
          <button type="button" className="ad-btn" disabled={!prevId} onClick={() => go(prevId)}>
            <Icon name="chevron_left" />
            {t('previous')}
          </button>
          <button type="button" className="ad-btn" disabled={!nextId} onClick={() => go(nextId)}>
            {t('next')}
            <Icon name="chevron_right" />
          </button>
        </>
      }
    >
      {error ? (
        <div className="ad-card">
          <div className="ad-empty" style={{ minHeight: 300 }}>
            <span className="ad-empty__icon is-quiet">
              <Icon name="error" />
            </span>
            <h3>{t('loadFailed')}</h3>
            <p>{error}</p>
            <div className="ad-empty__actions">
              <button type="button" className="ad-btn ad-btn--lg" onClick={() => void load()}>
                {t('retry')}
              </button>
            </div>
          </div>
        </div>
      ) : !detail || !proposed ? (
        <div className="ad-card">
          <Skeleton rows={10} />
        </div>
      ) : (
        <>
          {!pending && (
            <div className="ad-alert ad-alert--warn" role="status">
              <Icon name="lock" />
              <span>
                {detail.isApproved
                  ? t('notPendingLive', { when: stampLine(detail.reviewedAt, locale) })
                  : detail.reviewNote
                    ? t('notPendingReturned', { note: detail.reviewNote })
                    : t('notPendingDraft')}
              </span>
            </div>
          )}
          {actionError && (
            <div className="ad-alert" role="alert">
              <Icon name="error" />
              {actionError}
            </div>
          )}

          <section className="ad-card ad-card__pad" style={{ marginBottom: 22 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{title}</h1>
              <span className="ad-pill ad-pill--quiet">{tl(`kind.${detail.category === 'dine' ? 'dine' : 'stay'}`)}</span>
              {pending ? (
                <span className="ad-pill ad-pill--draft">
                  <span className="ad-dot" />
                  {t('versionPending', { version })}
                </span>
              ) : detail.isApproved ? (
                <span className="ad-pill ad-pill--ok">
                  <span className="ad-dot" />
                  {t('versionLive', { version: liveVersion })}
                </span>
              ) : (
                <span className="ad-pill ad-pill--bad">{tl('status.changes_requested')}</span>
              )}
            </div>
            <div className="ad-meta">
              <span>
                <Icon name="location_on" />
                {[detail.subcity, 'Addis Ababa'].filter(Boolean).join(', ')}
              </span>
              <span>
                <Icon name="person" />
                {t('submittedBy')} <b>{detail.ownerName || detail.ownerEmail || '—'}</b>
              </span>
              {detail.submittedAt && (
                <span>
                  <Icon name="schedule" />
                  {submitted.greg} / {submitted.ec} · {submitted.time}
                </span>
              )}
            </div>
            {pending && (
              <span className={`ad-sla-chip${sla.tone === 'late' ? ' is-late' : ''}`}>
                <Icon name="timer" />
                {t('slaTarget')} <b>{sla.tone === 'late' ? t('slaLate', { hours: sla.hours }) : t('slaValue')}</b>
              </span>
            )}
            <div className="ad-tabs" role="tablist">
              {(['map', 'photos', 'pricing'] as Tab[]).map((key) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={`ad-tab${tab === key ? ' is-on' : ''}`} onClick={() => setTab(key)}>
                  {t(`tabs.${key}`, { count: images.length })}
                </button>
              ))}
            </div>
          </section>

          <div className="ad-review" style={{ gridTemplateColumns: 'minmax(0, 1fr) 264px' }}>
            <div>
              {tab === 'map' && (
                <section className="ad-card ad-card__pad">
                  <div className="ad-mapbar">
                    <div className="ad-seg" role="tablist" aria-label={t('floorsLabel')}>
                      {floors.map((name, i) => (
                        <button key={name + i} type="button" role="tab" aria-selected={floor === i} className={floor === i ? 'is-on' : ''} onClick={() => setFloor(i)}>
                          {t('floorTab', { name, count: proposed.spots.filter((s) => (s.layout.floor ?? 0) === i).length })}
                        </button>
                      ))}
                    </div>
                    <div className="ad-seg">
                      <button type="button" className={view === '2d' ? 'is-on' : ''} onClick={() => setView('2d')}>
                        2D
                      </button>
                      <button type="button" className={view === '3d' ? 'is-on' : ''} onClick={() => setView('3d')}>
                        3D
                      </button>
                    </div>
                    <label className={`ad-compare${live ? '' : ' is-disabled'}`} title={live ? undefined : t('compareNone')}>
                      <input type="checkbox" checked={compareLive} disabled={!live} onChange={(e) => setCompareLive(e.target.checked)} />
                      {t('compare', { version: liveVersion })}
                    </label>
                  </div>

                  {view === '3d' ? (
                    <div className="ad-3d">
                      <IsometricFloor
                        width={proposed.width}
                        depth={proposed.depth}
                        rooms={floorSpots.map(
                          (s): RoomStatus => ({
                            roomId: s.zoneId,
                            zoneId: s.zoneId,
                            name: s.name,
                            price: s.price,
                            capacity: s.layout.seats,
                            status: s.isActive ? 'available' : 'offline',
                            layout: s.layout,
                          }),
                        )}
                        onSelect={() => undefined}
                      />
                    </div>
                  ) : (
                    <div className="ad-grid-bg">
                      {cards.length === 0 ? (
                        <p style={{ margin: 0, padding: 30, textAlign: 'center', color: 'var(--g-muted)', fontSize: 13 }}>{t('emptyFloor')}</p>
                      ) : (
                        <div className="ad-rooms">
                          {cards.map((card) => (
                            <RoomCard key={card.key} card={card} status={statusFor(card)} showDiff={compareLive} />
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="ad-autocheck">
                    <b>{t('auto.title')}</b>
                    {auto
                      .filter((c) => c.key !== 'photos')
                      .map((c) => (
                        <span key={c.key} className={c.ok ? '' : 'is-bad'}>
                          <Icon name={c.ok ? 'check_circle' : 'error'} />
                          {t(`auto.${c.key}${c.ok ? 'Ok' : 'Bad'}`, { count: c.count })}
                        </span>
                      ))}
                  </div>
                </section>
              )}

              {tab === 'photos' && (
                <section className="ad-card ad-card__pad">
                  <h2>{t('photos.title', { count: images.length })}</h2>
                  <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--g-muted)' }}>{t('photos.subtitle', { name: detail.name ?? '', version })}</p>
                  {images.length > 0 && (
                    <span className={`ad-pill ${Object.values(photoMarks).filter((m) => m === 'ok').length === images.length ? 'ad-pill--ok' : 'ad-pill--quiet'}`} style={{ marginTop: 12 }}>
                      <Icon name="verified_user" />
                      {t('photos.verifiedCount', { done: Object.values(photoMarks).filter((m) => m === 'ok').length, count: images.length })}
                    </span>
                  )}
                  {images.length === 0 ? (
                    <div className="ad-empty" style={{ minHeight: 200 }}>
                      <span className="ad-empty__icon is-quiet">
                        <Icon name="hide_image" />
                      </span>
                      <h3 style={{ fontSize: 17 }}>{t('photos.none')}</h3>
                      <p>{t('photos.noneBody')}</p>
                    </div>
                  ) : (
                    <div className="ad-photos">
                      {images.map((src, i) => (
                        <div key={src + i} className={`ad-photo${photoMarks[i] === 'flag' ? ' is-flag' : ''}`}>
                          <a className="ad-photo__img" href={src} target="_blank" rel="noreferrer" style={{ backgroundImage: `url("${src}")` }} aria-label={t('photos.open', { n: i + 1 })}>
                            {photoMarks[i] === 'ok' && <span className="ad-pill ad-pill--ok">{t('photos.verified')}</span>}
                            {photoMarks[i] === 'flag' && <span className="ad-pill ad-pill--bad">{t('photos.flagged')}</span>}
                            {i === 0 && !photoMarks[i] && <span className="ad-pill ad-pill--draft">{t('photos.cover')}</span>}
                          </a>
                          <div className="ad-photo__body">
                            <strong>{t('photos.photo', { n: i + 1 })}</strong>
                            <small>{i === 0 ? t('photos.coverHint') : detail.name}</small>
                            <div className="ad-photo__tools">
                              <button type="button" className={photoMarks[i] === 'ok' ? 'is-ok' : ''} aria-label={t('photos.approve')} title={t('photos.approve')} onClick={() => togglePhoto(i, 'ok')}>
                                <Icon name="check_circle" />
                              </button>
                              <button type="button" className={photoMarks[i] === 'flag' ? 'is-bad' : ''} aria-label={t('photos.flag')} title={t('photos.flag')} onClick={() => togglePhoto(i, 'flag')}>
                                <Icon name="flag" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="ad-divider" />
                  <h2>{t('amenities.title')}</h2>
                  {amenities && Object.values(amenities).some((g) => g.length) ? (
                    <div className="ad-amen">
                      {(Object.keys(amenities) as Array<keyof typeof amenities>).map((group) => (
                        <div key={group}>
                          <h4>{t(`amenities.${group}`)}</h4>
                          <ul>
                            {amenities[group].map((a) => (
                              <li key={a}>
                                <Icon name="check" />
                                {a}
                              </li>
                            ))}
                            {!amenities[group].length && <li style={{ opacity: 0.6 }}>—</li>}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--g-muted)' }}>{t('amenities.none')}</p>
                  )}
                  <div className="ad-autocheck">
                    <b>{t('auto.title')}</b>
                    {auto
                      .filter((c) => c.key === 'photos')
                      .map((c) => (
                        <span key={c.key} className={c.ok ? '' : 'is-bad'}>
                          <Icon name={c.ok ? 'check_circle' : 'error'} />
                          {t(`auto.photos${c.ok ? 'Ok' : 'Bad'}`, { count: c.count })}
                        </span>
                      ))}
                    <span className={images.length ? '' : 'is-bad'}>
                      <Icon name={images.length ? 'check_circle' : 'error'} />
                      {images.length ? t('auto.coverOk') : t('auto.coverBad')}
                    </span>
                  </div>
                </section>
              )}

              {tab === 'pricing' && (
                <section className="ad-card ad-table-card">
                  <div className="ad-card__pad" style={{ paddingBottom: 0 }}>
                    <div className="ad-card__head">
                      <div>
                        <h2>{t('pricing.title')}</h2>
                        <p>{t('pricing.subtitle')}</p>
                      </div>
                      {detail.priceFrom ? <small>{t('pricing.from', { price: money(detail.priceFrom) })}</small> : null}
                    </div>
                  </div>
                  <div className="ad-table-wrap">
                    <table className="ad-table ad-price-table">
                      <thead>
                        <tr>
                          <th>{t('pricing.spot')}</th>
                          <th>{t('pricing.area')}</th>
                          <th>{t('pricing.capacity')}</th>
                          {live && <th className="is-num">{t('pricing.live', { version: liveVersion })}</th>}
                          <th className="is-num">{live ? t('pricing.proposed', { version }) : t('pricing.rate')}</th>
                          <th>{t('pricing.change')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prices.map((row) => (
                          <tr key={row.spot.zoneId + row.change} style={row.change === 'removed' ? { opacity: 0.55 } : undefined}>
                            <td>
                              <strong>{row.spot.name}</strong>
                              {!row.spot.isActive && <small>{t('pricing.inactive')}</small>}
                            </td>
                            <td>{row.area || '—'}</td>
                            <td>{t('guests', { count: row.spot.layout.seats ?? 1 })}</td>
                            {live && <td className="is-num">{row.before !== undefined ? `${money(row.before)} ETB` : '—'}</td>}
                            <td className="is-num">
                              {row.change === 'removed' ? '—' : row.spot.price > 0 ? `${money(row.spot.price)} ETB` : <span style={{ color: '#b3261e', fontWeight: 600 }}>{t('pricing.noPrice')}</span>}
                            </td>
                            <td>
                              <span className={row.change === 'up' || row.change === 'down' ? 'ad-diff-up' : row.change === 'new' ? 'ad-diff-new' : ''}>
                                {row.change === 'up' || row.change === 'down'
                                  ? `${row.change === 'up' ? '+' : '−'}${money(Math.abs(row.spot.price - (row.before ?? 0)))} ETB`
                                  : t(`pricing.changes.${row.change}`)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="ad-card__pad" style={{ paddingTop: 0 }}>
                    <div className="ad-autocheck">
                      <b>{t('auto.title')}</b>
                      {auto
                        .filter((c) => c.key === 'priced')
                        .map((c) => (
                          <span key={c.key} className={c.ok ? '' : 'is-bad'}>
                            <Icon name={c.ok ? 'check_circle' : 'error'} />
                            {t(`auto.priced${c.ok ? 'Ok' : 'Bad'}`, { count: c.count })}
                          </span>
                        ))}
                      <span>
                        <Icon name="info" />
                        {t('pricing.vatNote')}
                      </span>
                    </div>
                  </div>
                </section>
              )}
            </div>

            <aside>
              {pending && (
                <section className="ad-card ad-card__pad">
                  <h2 style={{ marginBottom: 14, fontSize: 17 }}>{t('actions.title')}</h2>
                  {CHECKS.map((c) => (
                    <label key={c} className="ad-check">
                      <input type="checkbox" checked={!!checks[c]} onChange={(e) => setChecks((v) => ({ ...v, [c]: e.target.checked }))} />
                      {t(`actions.checks.${c}`)}
                    </label>
                  ))}
                  <label className="ad-label" htmlFor="ad-l-reason" style={{ marginTop: 18 }}>
                    {t('actions.reason')}
                  </label>
                  <select id="ad-l-reason" className="ad-select ad-select--block" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">{t('actions.reasonPlaceholder')}</option>
                    {reasons.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <label className="ad-label" htmlFor="ad-l-notes">
                    {t('actions.notes')}
                  </label>
                  <textarea id="ad-l-notes" className="ad-textarea" placeholder={t('actions.notesPlaceholder')} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={900} />
                  <div className="ad-side-actions">
                    <button type="button" className="ad-btn ad-btn--lg ad-btn--primary ad-btn--block" disabled={!allChecked || acting} onClick={() => void approve()}>
                      {acting ? t('actions.saving') : t('actions.approve')}
                    </button>
                    <button type="button" className="ad-btn ad-btn--lg ad-btn--block" disabled={acting} onClick={() => setRejecting(true)}>
                      {t('actions.return')}
                    </button>
                    {!allChecked && <small style={{ fontSize: 12, color: 'var(--g-muted)', lineHeight: 1.4 }}>{t('actions.hint')}</small>}
                  </div>
                </section>
              )}
              <section className="ad-card ad-card__pad">
                <h2 style={{ marginBottom: 16, fontSize: 17 }}>{t('history')}</h2>
                <HistoryList events={history} locale={locale} />
                {isVersion && !detail.history?.some((e) => e.action === 'approved') && (
                  <ul className="ad-hist ad-hist--plain" style={{ marginTop: 16 }}>
                    <li className="is-ok">
                      <strong>{t('liveNow', { version: liveVersion })}</strong>
                    </li>
                  </ul>
                )}
              </section>
            </aside>
          </div>

          {rejecting && (
            <RejectModal
              title={t('returnTitle', { name: detail.name ?? '' })}
              reasons={reasons}
              initialReason={reason || undefined}
              initialNote={notes}
              confirmLabel={t('confirmReturn')}
              busy={acting}
              error={actionError}
              onConfirm={(text) => void sendBack(text)}
              onClose={() => setRejecting(false)}
            />
          )}
        </>
      )}
    </AdminLayout>
  );
}

function RoomCard({ card, status, showDiff }: { card: AreaCard; status: AreaCard['status']; showDiff: boolean }) {
  const t = useTranslations('admin.listing');
  if (card.common) {
    return (
      <div className="ad-room is-common">
        <div className="ad-room__head">
          <div>
            <strong>{card.name}</strong>
            <small>{card.area?.label || t(`areaType.${card.area?.type ?? 'common'}`)}</small>
          </div>
          <span className="ad-pill ad-pill--quiet">{t('common')}</span>
        </div>
        {card.features.length > 0 && (
          <div className="ad-room__foot">
            {card.features.map((f) => (
              <Icon key={f} name={FEATURE_ICONS[f as keyof typeof FEATURE_ICONS] ?? 'circle'} />
            ))}
            {card.features.map((f) => t(`feature.${f}`)).join(' & ')}
          </div>
        )}
      </div>
    );
  }
  const sum = summarize(card.spots);
  const cls =
    status === 'unchanged'
      ? ' is-ok'
      : status === 'price' || status === 'updated'
        ? ' is-changed'
        : status === 'new'
          ? ' is-new'
          : status === 'removed'
            ? ' is-removed'
            : status === 'inactive'
              ? ' is-off'
              : '';
  const pill =
    status === 'unchanged' ? (
      <span className="ad-pill ad-pill--ok">
        <Icon name="verified_user" />
        {t('cardStatus.unchanged')}
      </span>
    ) : status === 'price' ? (
      <span className="ad-pill ad-pill--draft">
        <Icon name="edit" />
        {t('cardStatus.price')}
      </span>
    ) : status === 'updated' ? (
      <span className="ad-pill ad-pill--draft">
        <Icon name="edit" />
        {t('cardStatus.updated')}
      </span>
    ) : status === 'new' ? (
      <span className="ad-pill ad-pill--review">
        <Icon name="add" />
        {t('cardStatus.new')}
      </span>
    ) : status === 'removed' ? (
      <span className="ad-pill ad-pill--bad">{t('cardStatus.removed')}</span>
    ) : status === 'inactive' ? (
      <span className="ad-pill ad-pill--quiet">{t('cardStatus.inactive')}</span>
    ) : (
      <span className="ad-pill ad-pill--quiet">{t('cardStatus.active')}</span>
    );
  return (
    <div className={`ad-room${cls}`}>
      <div className="ad-room__head">
        <div>
          <strong>{card.name}</strong>
          <small>{t(`summary.${sum.kind}`, { count: sum.count, guests: sum.seats })}</small>
        </div>
        {pill}
      </div>
      <div className="ad-room__rate">
        {t('baseRate')}
        <span>
          {showDiff && card.liveRate !== undefined && card.rate !== undefined && card.liveRate !== card.rate && <s>{money(card.liveRate)}</s>}
          <b>{card.rate !== undefined ? t('perNight', { price: money(card.rate) }) : t('pricing.noPrice')}</b>
        </span>
      </div>
    </div>
  );
}
