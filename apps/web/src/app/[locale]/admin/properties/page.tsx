'use client';

import type { MerchantPropertySummary } from '@ethiopia-booking/api-types';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { LISTING_SLA_HOURS, Skeleton, SlaText, bothDates, slaFor } from '@/components/admin/adminUi';
import { Icon } from '@/components/guest/ui';
import { api, getToken } from '@/lib/api-client';

type Tab = 'pending' | 'changes_requested' | 'live';
const TABS: Tab[] = ['pending', 'changes_requested', 'live'];

/** Listings & floor maps waiting for a decision: new listings and new versions of live ones. */
export default function AdminPropertiesPage() {
  const t = useTranslations('admin.listings');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const [lists, setLists] = useState<Record<Tab, MerchantPropertySummary[]>>({ pending: [], changes_requested: [], live: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('pending');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'stay' | 'dine'>('all');

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [pending, changes, live] = await Promise.all(TABS.map((s) => api.listAdminProperties(token, s)));
      setLists({ pending, changes_requested: changes, live });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) router.replace(`/${locale}/admin/properties/${id}`);
    else void load();
  }, [load, locale, router]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lists[tab]
      .filter((r) => kind === 'all' || r.category === kind)
      .filter((r) => !q || [r.name, r.subcity, r.ownerName, r.ownerEmail].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) =>
        tab === 'pending' ? (a.submittedAt ?? '').localeCompare(b.submittedAt ?? '') : (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''),
      );
  }, [lists, tab, kind, query]);

  const versions = lists.pending.filter((r) => r.isApproved).length;
  const open = (id?: string) => id && router.push(`/${locale}/admin/properties/${id}`);

  return (
    <AdminLayout crumbIcon="map" crumbs={[{ label: t('title') }]}>
      <div className="ad-head">
        <div>
          <h1>{t('title')}</h1>
          <p>{t('subtitle')}</p>
        </div>
        {!loading && !error && lists.pending.length === 0 && (
          <span className="ad-queue-clear">
            <Icon name="check_circle" />
            {t('queueClear')}
          </span>
        )}
      </div>

      {error && (
        <div className="ad-alert" role="alert">
          <Icon name="error" />
          <span>
            {error}{' '}
            <button type="button" className="ad-btn ad-btn--link" onClick={() => void load()}>
              {t('retry')}
            </button>
          </span>
        </div>
      )}

      <div className="ad-kpis">
        <div className="ad-kpi">
          <span>{t('kpi.pending')}</span>
          <strong>{loading ? '–' : lists.pending.length - versions}</strong>
          <small>{t('kpi.pendingHint')}</small>
          <i>
            <Icon name="schedule" />
          </i>
        </div>
        <div className="ad-kpi">
          <span>{t('kpi.versions')}</span>
          <strong>{loading ? '–' : versions}</strong>
          <small>{t('kpi.versionsHint')}</small>
          <i className="is-review">
            <Icon name="difference" />
          </i>
        </div>
        <div className="ad-kpi">
          <span>{t('kpi.changes')}</span>
          <strong>{loading ? '–' : lists.changes_requested.length}</strong>
          <small>{t('kpi.changesHint')}</small>
          <i className="is-bad">
            <Icon name="edit_note" />
          </i>
        </div>
        <div className="ad-kpi">
          <span>{t('kpi.live')}</span>
          <strong>{loading ? '–' : lists.live.length}</strong>
          <small className="is-ok">{t('kpi.liveHint')}</small>
          <i className="is-ok">
            <Icon name="public" />
          </i>
        </div>
      </div>

      <div className="ad-card ad-filters">
        <div className="ad-filters__row">
          <label className="ad-search">
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} />
          </label>
          <select className="ad-select" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label={t('typeLabel')}>
            <option value="all">{t('typeAll')}</option>
            <option value="stay">{t('typeStay')}</option>
            <option value="dine">{t('typeDining')}</option>
          </select>
        </div>
        <div className="ad-chips" role="tablist">
          {TABS.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={`ad-chip${tab === key ? ' is-on' : ''}`} onClick={() => setTab(key)}>
              {t(`tabs.${key}`, { count: lists[key].length })}
            </button>
          ))}
        </div>
      </div>

      <div className="ad-card ad-table-card">
        {loading ? (
          <Skeleton rows={6} columns={['listing', 'type', 'subcity', 'spots', 'submitted', 'sla', 'status'].map((c) => t(`cols.${c}`))} />
        ) : rows.length === 0 ? (
          <div className="ad-empty">
            <span className={`ad-empty__icon${tab === 'pending' && !query ? '' : ' is-quiet'}`}>
              <Icon name={tab === 'pending' && !query ? 'check_circle' : 'map'} />
            </span>
            <h3>{query ? t('noMatch') : t(`empty.${tab}`)}</h3>
            <p>{t('emptyBody')}</p>
            {tab === 'pending' && (
              <div className="ad-empty__actions">
                <button type="button" className="ad-btn ad-btn--lg" onClick={() => setTab('live')}>
                  {t('viewLive', { count: lists.live.length })}
                </button>
                <button type="button" className="ad-btn ad-btn--link" onClick={() => void load()}>
                  <Icon name="refresh" />
                  {t('refresh')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t('cols.listing')}</th>
                  <th>{t('cols.type')}</th>
                  <th>{t('cols.subcity')}</th>
                  <th>{t('cols.spots')}</th>
                  <th>{t('cols.submitted')}</th>
                  <th>{t('cols.sla')}</th>
                  <th>{t('cols.status')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const d = bothDates(r.submittedAt, locale);
                  const isVersion = r.isApproved && r.submittedForReview;
                  return (
                    <tr key={r.id} onClick={() => open(r.id)} onKeyDown={(e) => e.key === 'Enter' && open(r.id)} tabIndex={0}>
                      <td>
                        <strong>{r.name}</strong>
                        <small>{r.ownerName || r.ownerEmail || '—'}</small>
                      </td>
                      <td>{t(`kind.${r.category === 'dine' ? 'dine' : 'stay'}`)}</td>
                      <td>{r.subcity ?? '—'}</td>
                      <td>{r.roomCount ?? 0}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.submittedAt ? d.greg : '—'}
                        {r.submittedAt && <small>{d.ec}</small>}
                      </td>
                      <td>
                        <SlaText sla={slaFor(r.submittedAt, !!r.submittedForReview, LISTING_SLA_HOURS)} />
                      </td>
                      <td>
                        {r.submittedForReview ? (
                          <span className={`ad-pill ${isVersion ? 'ad-pill--draft' : 'ad-pill--review'}`}>
                            <span className="ad-dot" />
                            {isVersion ? t('status.version') : t('status.pending')}
                          </span>
                        ) : r.isApproved ? (
                          <span className="ad-pill ad-pill--ok">
                            <Icon name="public" />
                            {t('status.live')}
                          </span>
                        ) : (
                          <span className="ad-pill ad-pill--bad">
                            <Icon name="edit_note" />
                            {t('status.changes_requested')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
