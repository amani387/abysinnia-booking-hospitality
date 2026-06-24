'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { MerchantBookingRow } from '@ethiopia-booking/api-types';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';

type Tab = 'upcoming' | 'today' | 'past' | 'cancelled';

function formatEtb(amount: number) {
  return `${amount.toLocaleString()} ETB`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function MerchantBookingsPage() {
  const t = useTranslations('merchant.bookings');
  const [tab, setTab] = useState<Tab>('upcoming');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<MerchantBookingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    api
      .listMerchantBookings(token, { status: tab, q: query || undefined })
      .then(setRows)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [tab, query]);

  return (
    <MerchantLayout title={t('title')} breadcrumb={t('breadcrumb')}>
      <div className="section-head">
        <div>
          <h2 className="page-title" style={{ fontSize: '1.5rem' }}>
            {t('manage')}
          </h2>
          <p className="text-muted">{t('subtitle')}</p>
        </div>
      </div>

      <div className="tabs mt-1">
        {(['upcoming', 'today', 'past', 'cancelled'] as Tab[]).map((key) => (
          <button key={key} type="button" className={`tabs__item${tab === key ? ' tabs__item--active' : ''}`} onClick={() => setTab(key)}>
            {t(`tabs.${key}`)}
          </button>
        ))}
      </div>

      <div className="merchant-toolbar mt-1">
        <input
          className="input merchant-toolbar__search"
          placeholder={t('search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="card mt-2 merchant-table-wrap">
        {loading ? (
          <div className="skeleton" style={{ height: 200 }} />
        ) : (
          <table className="merchant-table">
            <thead>
              <tr>
                <th>{t('ref')}</th>
                <th>{t('guest')}</th>
                <th>{t('property')}</th>
                <th>{t('room')}</th>
                <th>{t('checkIn')}</th>
                <th>{t('status')}</th>
                <th>{t('amount')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-muted">
                    —
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.bookingId}>
                    <td>{r.refNumber}</td>
                    <td>
                      <span className="merchant-table__avatar">{r.guestName?.charAt(0)}</span> {r.guestName}
                    </td>
                    <td>{r.propertyName}</td>
                    <td>{r.roomName}</td>
                    <td>{formatDate(r.checkIn ?? '')}</td>
                    <td>
                      <span className={`badge badge--${r.status === 'confirmed' ? 'confirmed' : r.status === 'cancelled' ? 'cancelled' : 'status'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>{formatEtb(r.amount ?? 0)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </MerchantLayout>
  );
}
