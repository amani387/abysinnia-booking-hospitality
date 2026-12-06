'use client';

import type { AdminVerificationRow } from '@ethiopia-booking/api-types';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { APPLICATION_SLA_HOURS, REQUIRED_DOCS, Skeleton, SlaText, bothDates, slaFor } from '@/components/admin/adminUi';
import { Icon } from '@/components/guest/ui';
import { api, getToken } from '@/lib/api-client';

type Filter = 'all' | 'pending' | 'rejected' | 'approved';
const FILTERS: Filter[] = ['all', 'pending', 'rejected', 'approved'];
const PAGE = 8;

const kindOf = (category?: string) => (category === 'restaurant' || category === 'dine' ? 'dining' : 'stay');

export default function AdminVerificationsPage() {
  const t = useTranslations('admin.queue');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const [rows, setRows] = useState<AdminVerificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('pending');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'stay' | 'dining'>('all');
  const [subcity, setSubcity] = useState('all');
  const [page, setPage] = useState(0);

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      setRows(await api.listAdminVerifications(token, 'all'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // Old deep links (?id=…) open the review page directly.
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) router.replace(`/${locale}/admin/verifications/${id}`);
    else void load();
  }, [load, locale, router]);

  useEffect(() => setPage(0), [filter, query, kind, subcity]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, pending: 0, rejected: 0, approved: 0 };
    for (const r of rows) if (r.status) c[r.status] += 1;
    return c;
  }, [rows]);

  const avgHours = useMemo(() => {
    const done = rows.filter((r) => r.reviewedAt && r.submittedAt);
    if (!done.length) return null;
    const total = done.reduce((s, r) => s + (new Date(r.reviewedAt!).getTime() - new Date(r.submittedAt!).getTime()), 0);
    return Math.max(0.1, total / done.length / 3_600_000);
  }, [rows]);

  const subcities = useMemo(() => [...new Set(rows.map((r) => r.subcity).filter(Boolean) as string[])].sort(), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => filter === 'all' || r.status === filter)
      .filter((r) => kind === 'all' || kindOf(r.category) === kind)
      .filter((r) => subcity === 'all' || r.subcity === subcity)
      .filter((r) => !q || [r.refId, r.legalName, r.tradeName, r.email, r.fullName, r.phone].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) =>
        a.status === 'pending' && b.status === 'pending'
          ? (a.submittedAt ?? '').localeCompare(b.submittedAt ?? '')
          : (b.submittedAt ?? '').localeCompare(a.submittedAt ?? ''),
      );
  }, [rows, filter, kind, subcity, query]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const shown = visible.slice(page * PAGE, page * PAGE + PAGE);
  const queueClear = !loading && !error && counts.pending === 0;
  const open = (id?: string) => id && router.push(`/${locale}/admin/verifications/${id}`);

  return (
    <AdminLayout crumbs={[{ label: t('crumbAdmin'), href: `/${locale}/admin` }, { label: t('title') }]}>
      <div className="ad-head">
        <div>
          <h1>{t('title')}</h1>
          <p>{t('subtitle')}</p>
        </div>
        {queueClear && (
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
          <strong>{loading ? '–' : counts.pending}</strong>
          <small>{t('kpi.pendingHint')}</small>
          <i>
            <Icon name="schedule" />
          </i>
        </div>
        <div className="ad-kpi">
          <span>{t('kpi.returned')}</span>
          <strong>{loading ? '–' : counts.rejected}</strong>
          <small>{t('kpi.returnedHint')}</small>
          <i className="is-bad">
            <Icon name="error" />
          </i>
        </div>
        <div className="ad-kpi">
          <span>{t('kpi.approved')}</span>
          <strong>{loading ? '–' : counts.approved}</strong>
          <small>{t('kpi.approvedHint')}</small>
          <i className="is-ok">
            <Icon name="verified" />
          </i>
        </div>
        <div className="ad-kpi">
          <span>{t('kpi.avg')}</span>
          <strong>{loading ? '–' : avgHours === null ? '—' : avgHours < 24 ? t('kpi.hours', { n: avgHours.toFixed(1) }) : t('kpi.days', { n: (avgHours / 24).toFixed(1) })}</strong>
          <small className={avgHours !== null && avgHours <= APPLICATION_SLA_HOURS ? 'is-ok' : ''}>{t('kpi.target')}</small>
          <i className="is-review">
            <Icon name="timer" />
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
            <option value="dining">{t('typeDining')}</option>
          </select>
          <select className="ad-select" value={subcity} onChange={(e) => setSubcity(e.target.value)} aria-label={t('subcityLabel')}>
            <option value="all">{t('subcityAll')}</option>
            {subcities.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="ad-chips" role="tablist">
          {FILTERS.map((f) => (
            <button key={f} type="button" role="tab" aria-selected={filter === f} className={`ad-chip${filter === f ? ' is-on' : ''}`} onClick={() => setFilter(f)}>
              {t(`filters.${f}`, { count: counts[f] })}
            </button>
          ))}
        </div>
      </div>

      <div className="ad-card ad-table-card">
        {loading ? (
          <Skeleton rows={6} columns={['ref', 'business', 'type', 'subcity', 'submitted', 'documents', 'sla', 'status'].map((c) => t(`cols.${c}`))} />
        ) : filter === 'pending' && counts.pending === 0 && !query && kind === 'all' && subcity === 'all' ? (
          <div className="ad-empty">
            <span className="ad-empty__icon">
              <Icon name="check_circle" />
            </span>
            <h3>{t('caughtUp.title')}</h3>
            <p>{t('caughtUp.body')}</p>
            <div className="ad-empty__actions">
              <button type="button" className="ad-btn ad-btn--lg" onClick={() => setFilter('approved')}>
                {t('caughtUp.viewApproved', { count: counts.approved })}
              </button>
              <button type="button" className="ad-btn ad-btn--link" onClick={() => void load()}>
                <Icon name="refresh" />
                {t('caughtUp.refresh')}
              </button>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="ad-empty" style={{ minHeight: 260 }}>
            <span className="ad-empty__icon is-quiet">
              <Icon name="search_off" />
            </span>
            <h3>{t('noMatch.title')}</h3>
            <p>{t('noMatch.body')}</p>
          </div>
        ) : (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>{t('cols.ref')}</th>
                    <th>{t('cols.business')}</th>
                    <th>{t('cols.type')}</th>
                    <th>{t('cols.subcity')}</th>
                    <th>{t('cols.submitted')}</th>
                    <th>{t('cols.documents')}</th>
                    <th>{t('cols.sla')}</th>
                    <th>{t('cols.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const d = bothDates(r.submittedAt, locale);
                    const docs = r.documentCount ?? 0;
                    return (
                      <tr
                        key={r.verificationId}
                        onClick={() => open(r.verificationId)}
                        onKeyDown={(e) => e.key === 'Enter' && open(r.verificationId)}
                        tabIndex={0}
                      >
                        <td className="ad-ref">{r.refId}</td>
                        <td>
                          <strong>{r.tradeName || r.legalName}</strong>
                          <small>{r.legalName}</small>
                        </td>
                        <td>{t(`kind.${kindOf(r.category)}`)}</td>
                        <td>{r.subcity ?? '—'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {d.greg}
                          <small>{d.ec}</small>
                        </td>
                        <td>
                          <span className={`ad-docs${docs < REQUIRED_DOCS.length ? ' is-bad' : ''}`}>
                            <Icon name={docs < REQUIRED_DOCS.length ? 'error' : 'check_circle'} />
                            {t('docs', { count: docs, total: REQUIRED_DOCS.length })}
                          </span>
                        </td>
                        <td>
                          <SlaText sla={slaFor(r.submittedAt, r.status === 'pending', APPLICATION_SLA_HOURS)} />
                        </td>
                        <td>
                          <StatusPill status={r.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="ad-pager">
              <span>{t('showing', { from: page * PAGE + 1, to: Math.min(visible.length, page * PAGE + PAGE), total: visible.length })}</span>
              <div>
                <button type="button" className="ad-btn" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  {t('previous')}
                </button>
                <button type="button" className="ad-btn" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
                  {t('next')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

function StatusPill({ status }: { status?: string }) {
  const t = useTranslations('admin.queue.status');
  if (status === 'approved')
    return (
      <span className="ad-pill ad-pill--ok">
        <Icon name="verified_user" />
        {t('approved')}
      </span>
    );
  if (status === 'rejected')
    return (
      <span className="ad-pill ad-pill--bad">
        <Icon name="error" />
        {t('rejected')}
      </span>
    );
  return (
    <span className="ad-pill ad-pill--review">
      <Icon name="visibility" />
      {t('pending')}
    </span>
  );
}
