'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { AdminVerificationRow } from '@ethiopia-booking/api-types';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { api, getToken } from '@/lib/api-client';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';

function formatDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AdminVerificationsPage() {
  const t = useTranslations('admin.verifications');
  const [queue, setQueue] = useState<AdminVerificationRow[]>([]);
  const [selected, setSelected] = useState<AdminVerificationRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  async function load() {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    try {
      const rows = await api.listAdminVerifications(token, 'pending');
      setQueue(rows);
      setSelected(rows[0] ?? null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function approve() {
    if (!selected?.verificationId) return;
    const token = getToken();
    if (!token) return;
    setActing(true);
    try {
      await api.approveVerification(selected.verificationId, token);
      notifyMerchantChanged();
      await load();
    } catch (err) {
      console.error(err);
    } finally {
      setActing(false);
    }
  }

  async function reject() {
    if (!selected?.verificationId) return;
    const token = getToken();
    if (!token) return;
    setActing(true);
    try {
      await api.rejectVerification(selected.verificationId, token);
      await load();
    } catch (err) {
      console.error(err);
    } finally {
      setActing(false);
    }
  }

  return (
    <AdminLayout title={t('title')}>
      <p className="text-muted mb-2">{t('subtitle')}</p>

      <div className="admin-split mt-2">
        <div className="card merchant-table-wrap">
          {loading ? (
            <div className="skeleton" style={{ height: 200 }} />
          ) : (
            <table className="merchant-table">
              <thead>
                <tr>
                  <th>{t('merchant')}</th>
                  <th>{t('applicationId')}</th>
                  <th>{t('submitted')}</th>
                  <th>{t('riskColumn')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {queue.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-muted">
                      No pending applications
                    </td>
                  </tr>
                ) : (
                  queue.map((row) => (
                    <tr
                      key={row.verificationId}
                      className={selected?.verificationId === row.verificationId ? 'merchant-table__row--active' : ''}
                      onClick={() => setSelected(row)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <strong>{row.legalName}</strong>
                        <br />
                        <span className="text-muted" style={{ fontSize: '0.82rem' }}>
                          {row.subcity}
                        </span>
                      </td>
                      <td>{row.refId}</td>
                      <td>{formatDate(row.submittedAt)}</td>
                      <td>
                        <span className="badge badge--confirmed">{t(`risk.${row.riskLevel ?? 'low'}`)}</span>
                      </td>
                      <td>›</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        <aside className="card admin-review-panel">
          {selected ? (
            <>
              <p className="section-label">{t('documentReview')}</p>
              <h2>{selected.legalName}</h2>
              <p className="text-muted">{selected.refId}</p>
              <p className="text-muted mt-1">
                {selected.category} · {selected.subcity}
              </p>

              <button type="button" className="btn btn--block mt-2" style={{ background: 'var(--secondary-container)', color: '#fff', boxShadow: 'none' }} disabled={acting} onClick={() => void approve()}>
                ✓ {t('approve')}
              </button>
              <button type="button" className="btn btn--ghost btn--block mt-1" style={{ borderColor: 'rgba(239,68,68,0.4)', color: 'var(--error)' }} disabled={acting} onClick={() => void reject()}>
                ✕ {t('reject')}
              </button>
              <p className="text-muted mt-2" style={{ fontSize: '0.72rem' }}>
                {t('auditNote')}
              </p>
            </>
          ) : (
            <p className="text-muted">Select an application</p>
          )}
        </aside>
      </div>
    </AdminLayout>
  );
}
