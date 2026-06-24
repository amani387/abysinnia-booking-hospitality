'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useState } from 'react';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';

const DEFAULT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect id="room-101" x="20" y="20" width="160" height="160" fill="#22c55e" rx="8"/><text x="100" y="105" text-anchor="middle" fill="white" font-size="14">101</text><rect id="room-102" x="220" y="20" width="160" height="160" fill="#22c55e" rx="8"/><text x="300" y="105" text-anchor="middle" fill="white" font-size="14">102</text></svg>';

function NewPropertyForm() {
  const t = useTranslations('merchant.newProperty');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<'hotel' | 'apartment' | 'guesthouse'>('hotel');
  const [subcity, setSubcity] = useState('Bole');
  const [specificArea, setSpecificArea] = useState('');
  const [description, setDescription] = useState('');
  const [priceFrom, setPriceFrom] = useState('');
  const [propertyId, setPropertyId] = useState<string | null>(editId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editId) return;
    const token = getToken();
    if (!token) return;
    api.getMerchantProperty(editId, token).then((p) => {
      setName(p.name ?? '');
      setSubcity(p.subcity ?? 'Bole');
      setDescription(p.description ?? '');
      setPriceFrom(p.priceFrom ? String(p.priceFrom) : '');
      setPropertyId(p.id ?? editId);
    }).catch(console.error);
  }, [editId]);

  async function saveDraft() {
    const token = getToken();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const body = {
        name,
        propertyType: category,
        category: 'stay' as const,
        subcity,
        specificArea: specificArea || undefined,
        description,
        priceFrom: priceFrom ? Number(priceFrom) : undefined,
      };
      if (propertyId) {
        await api.updateMerchantProperty(propertyId, body, token);
      } else {
        const created = await api.createMerchantProperty(body, token);
        setPropertyId(created.id ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function submitReview() {
    const token = getToken();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      let id = propertyId;
      if (!id) {
        const created = await api.createMerchantProperty(
          {
            name,
            propertyType: category,
            category: 'stay',
            subcity,
            specificArea: specificArea || undefined,
            description,
            priceFrom: priceFrom ? Number(priceFrom) : undefined,
          },
          token,
        );
        id = created.id ?? null;
        setPropertyId(id);
      } else {
        await api.updateMerchantProperty(
          id,
          {
            name,
            propertyType: category,
            category: 'stay',
            subcity,
            specificArea: specificArea || undefined,
            description,
            priceFrom: priceFrom ? Number(priceFrom) : undefined,
          },
          token,
        );
      }
      if (!id) throw new Error('Property not created');

      const hasPlan = await api.getMerchantProperty(id, token);
      if (!hasPlan.floorPlans?.length) {
        await api.upsertFloorPlan(
          id,
          {
            svgContent: DEFAULT_SVG,
            planName: 'Main Floor',
            rooms: [
              { zoneId: 'room-101', name: 'Room 101', price: Number(priceFrom) || 3500, capacity: 2 },
              { zoneId: 'room-102', name: 'Room 102', price: Number(priceFrom) || 3200, capacity: 2 },
            ],
          },
          token,
        );
      }

      await api.submitPropertyForReview(id, token);
      router.push(`/${locale}/merchant/properties`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit');
    } finally {
      setSaving(false);
    }
  }

  return (
    <MerchantLayout breadcrumb={t('breadcrumb')}>
      <h1 className="page-title">{t('title')}</h1>
      <p className="text-muted mb-2">{t('subtitle')}</p>

      <div className="merchant-split">
        <section className="card">
          <h2>{t('basics')}</h2>
          <p className="text-muted mb-2" style={{ fontSize: '0.88rem' }}>
            {t('basicsHint')}
          </p>

          <div className="field">
            <label htmlFor="name">{t('propertyName')}</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>

          <div className="field mt-1">
            <label>{t('category')}</label>
            <div className="category-toggle category-toggle--triple">
              {(['hotel', 'apartment', 'guesthouse'] as const).map((c) => (
                <button key={c} type="button" className={category === c ? 'is-active' : ''} onClick={() => setCategory(c)}>
                  {t(`categories.${c}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="merchant-form-grid mt-1">
            <div className="field">
              <label>{t('subcity')}</label>
              <select className="select" value={subcity} onChange={(e) => setSubcity(e.target.value)}>
                <option>Bole</option>
                <option>Kazanchis</option>
                <option>Piassa</option>
              </select>
            </div>
            <div className="field">
              <label>{t('area')}</label>
              <input className="input" placeholder="e.g. Near Edna Mall" value={specificArea} onChange={(e) => setSpecificArea(e.target.value)} />
            </div>
          </div>

          <div className="field mt-1">
            <label>{t('propertyName')}</label>
            <textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" />
          </div>

          <div className="field mt-1">
            <label>Price from (ETB)</label>
            <input className="input" type="number" value={priceFrom} onChange={(e) => setPriceFrom(e.target.value)} />
          </div>
        </section>

        <aside className="card card--glass merchant-preview">
          <p className="section-label">👁 {t('livePreview')}</p>
          <div className="summary-card__thumb" aria-hidden />
          <h3>{name || t('previewName')}</h3>
          <p className="text-muted">{subcity}, Addis Ababa</p>
          {priceFrom && (
            <p className="merchant-stat__value mt-1" style={{ fontSize: '1.1rem' }}>
              {Number(priceFrom).toLocaleString()} ETB <span className="text-muted" style={{ fontSize: '0.85rem' }}>/ night</span>
            </p>
          )}
          <div className="alert alert--info mt-2">{t('previewNote')}</div>
        </aside>
      </div>

      {error && <div className="alert alert--error mt-2">{error}</div>}

      <div className="merchant-sticky-bar">
        <span className="merchant-sticky-bar__status">{propertyId ? `● ${t('autosaved')}` : '● Draft'}</span>
        <div className="merchant-sticky-bar__actions">
          <Link href={`/${locale}/merchant/properties`} className="btn btn--ghost">
            {t('discard')}
          </Link>
          <button type="button" className="btn btn--ghost" disabled={saving} onClick={() => void saveDraft()}>
            {t('saveDraft')}
          </button>
          {propertyId && (
            <Link href={`/${locale}/merchant/properties/${propertyId}/floor-plan`} className="btn btn--ghost">
              Floor plan
            </Link>
          )}
          <button type="button" className="btn" disabled={saving || !name} onClick={() => void submitReview()}>
            {saving ? '…' : t('submitReview')}
          </button>
        </div>
      </div>
    </MerchantLayout>
  );
}

export default function NewPropertyPage() {
  return (
    <Suspense fallback={<div className="skeleton" style={{ height: 400 }} />}>
      <NewPropertyForm />
    </Suspense>
  );
}
