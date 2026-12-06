'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useState } from 'react';
import { MerchantLayout } from '@/components/merchant/MerchantLayout';
import { api, getToken } from '@/lib/api-client';

type PropertyType = 'hotel' | 'apartment' | 'guesthouse' | 'restaurant';

const PROPERTY_TYPES: PropertyType[] = ['hotel', 'guesthouse', 'apartment', 'restaurant'];

type Policy = 'flexible' | 'moderate' | 'non_refundable';
const POLICIES: Policy[] = ['flexible', 'moderate', 'non_refundable'];

function NewPropertyForm() {
  const t = useTranslations('merchant.newProperty');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<PropertyType>('hotel');
  const [subcity, setSubcity] = useState('Bole');
  const [specificArea, setSpecificArea] = useState('');
  const [description, setDescription] = useState('');
  const [priceFrom, setPriceFrom] = useState('');
  const [policy, setPolicy] = useState<Policy>('flexible');
  const [propertyId, setPropertyId] = useState<string | null>(editId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editId) return;
    const token = getToken();
    if (!token) return;
    api.getMerchantProperty(editId, token).then((p) => {
      setName(p.name ?? '');
      if (p.category === 'dine') setCategory('restaurant');
      setSubcity(p.subcity ?? 'Bole');
      setDescription(p.description ?? '');
      setPriceFrom(p.priceFrom ? String(p.priceFrom) : '');
      if (p.cancellationPolicy && POLICIES.includes(p.cancellationPolicy as Policy)) setPolicy(p.cancellationPolicy as Policy);
      setPropertyId(p.id ?? editId);
    }).catch(console.error);
  }, [editId]);

  /** Creates or updates the property and returns its id. */
  async function persist(token: string): Promise<string> {
    const body = {
      name,
      propertyType: category,
      category: category === 'restaurant' ? ('dine' as const) : ('stay' as const),
      subcity,
      specificArea: specificArea || undefined,
      description,
      priceFrom: priceFrom ? Number(priceFrom) : undefined,
      cancellationPolicy: policy,
    };
    if (propertyId) {
      await api.updateMerchantProperty(propertyId, body, token);
      return propertyId;
    }
    const created = await api.createMerchantProperty(body, token);
    if (!created.id) throw new Error('Property not created');
    setPropertyId(created.id);
    return created.id;
  }

  async function run(action: (token: string) => Promise<void>, fallback: string) {
    const token = getToken();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      await action(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
    } finally {
      setSaving(false);
    }
  }

  const saveDraft = () => run(async (token) => void (await persist(token)), 'Could not save');

  const setupFloor = () =>
    run(async (token) => {
      const id = await persist(token);
      router.push(`/${locale}/merchant/properties/${id}/floor-plan`);
    }, 'Could not save');

  /** Submits for review once the floor has at least one table or bed; otherwise opens the floor builder. */
  const submitReview = () =>
    run(async (token) => {
      const id = await persist(token);
      const saved = await api.getMerchantProperty(id, token);
      if (!saved.floorPlans?.length || !saved.rooms?.length) {
        router.push(`/${locale}/merchant/properties/${id}/floor-plan`);
        return;
      }
      await api.submitPropertyForReview(id, token);
      router.push(`/${locale}/merchant/properties`);
    }, 'Could not submit');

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
            <div className="category-toggle category-toggle--quad">
              {PROPERTY_TYPES.map((c) => (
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

          <fieldset className="field mt-2 policy-field">
            <legend>{t('policy.title')}</legend>
            <p className="text-muted" style={{ fontSize: '0.85rem', margin: '0 0 10px' }}>
              {t('policy.hint')}
            </p>
            <div className="policy-options" role="radiogroup" aria-label={t('policy.title')}>
              {POLICIES.map((p) => (
                <label key={p} className={`policy-option${policy === p ? ' is-active' : ''}`}>
                  <input type="radio" name="policy" value={p} checked={policy === p} onChange={() => setPolicy(p)} />
                  <span>
                    <strong>{t(`policy.${p}.name`)}</strong>
                    <small>{t(`policy.${p}.rule`)}</small>
                  </span>
                </label>
              ))}
            </div>
            <p className="text-muted" style={{ fontSize: '0.8rem', marginTop: 10 }}>
              {t('policy.fees')}
            </p>
          </fieldset>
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
          <p className="text-muted mt-1" style={{ fontSize: '0.85rem' }}>
            {t('floorNext')}
          </p>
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
          <button type="button" className="btn btn--ghost" disabled={saving || !name} onClick={() => void setupFloor()}>
            {t('setupFloor')}
          </button>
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
