'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { MerchantPropertySummary } from '@ethiopia-booking/api-types';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { api, getToken } from '@/lib/api-client';

export default function AdminPropertiesPage() {
  const t = useTranslations('admin.properties');
  const [properties, setProperties] = useState<MerchantPropertySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  async function load() {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    try {
      setProperties(await api.listPendingProperties(token));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function approve(propertyId: string) {
    const token = getToken();
    if (!token) return;
    setActing(propertyId);
    try {
      await api.approveProperty(propertyId, token);
      await load();
    } catch (err) {
      console.error(err);
    } finally {
      setActing(null);
    }
  }

  return (
    <AdminLayout title={t('title')}>
      {loading ? (
        <div className="skeleton card" style={{ height: 200 }} />
      ) : properties.length === 0 ? (
        <div className="empty-state card">
          <p>{t('placeholder')}</p>
        </div>
      ) : (
        <div className="merchant-property-grid">
          {properties.map((p) => (
            <article key={p.id} className="card merchant-property-card">
              <span className="badge badge--status">pending review</span>
              <h3>{p.name}</h3>
              <p className="text-muted">
                {p.subcity} · {p.roomCount} rooms
              </p>
              {p.priceFrom != null && <p>From Br {p.priceFrom.toLocaleString()}</p>}
              <button type="button" className="btn btn--sm mt-1" disabled={acting === p.id} onClick={() => void approve(p.id!)}>
                {acting === p.id ? '…' : 'Approve listing'}
              </button>
            </article>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}
