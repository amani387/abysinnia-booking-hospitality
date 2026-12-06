'use client';

import type { MerchantDocument } from '@ethiopia-booking/api-types';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import { OnboardingFrame } from '@/components/merchant/OnboardingFrame';
import { notifyMerchantChanged, useMerchantSession } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';
import { formatEthiopian } from '@/lib/ethiopianDate';

const STEPS = ['business', 'documents', 'payout', 'review'] as const;
const DOC_TYPES = ['tradeLicense', 'tinCertificate', 'ownerId'] as const;
type DocType = (typeof DOC_TYPES)[number];
type Kind = 'stay' | 'dine';
type PayoutMethod = 'bank' | 'telebirr';

const SUBCITIES = [
  'Bole',
  'Kirkos',
  'Arada',
  'Lideta',
  'Yeka',
  'Kolfe Keranio',
  'Nifas Silk-Lafto',
  'Akaky Kaliti',
  'Gullele',
  'Addis Ketema',
  'Lemi Kura',
];
const BANKS = [
  'Commercial Bank of Ethiopia (CBE)',
  'Awash Bank',
  'Bank of Abyssinia',
  'Dashen Bank',
  'Hibret Bank',
  'Wegagen Bank',
  'Cooperative Bank of Oromia',
  'Zemen Bank',
  'Nib International Bank',
];
const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const DOC_ORDER = ['tradeLicense', 'tinCertificate', 'ownerId'];
const MIN_DESCRIPTION = 20;
const PHONE = /^(?:\+?251|0)?[79]\d{8}$/;
const DOC_ICONS: Record<DocType, string> = {
  tradeLicense: 'description',
  tinCertificate: 'receipt_long',
  ownerId: 'badge',
};

type Upload = {
  progress?: number;
  error?: string;
  errorKind?: 'size' | 'type' | 'upload';
  fileName?: string;
};
type Draft = {
  step: number;
  legalName: string;
  tradeName: string;
  kind: Kind;
  subcity: string;
  address: string;
  phone: string;
  description: string;
  documents: Partial<Record<DocType, MerchantDocument>>;
  method: PayoutMethod;
  bankName: string;
  accountName: string;
  accountNumber: string;
};

const draftKey = (userId: string) => `ab.merchantDraft.${userId}`;

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function megabytes(bytes?: number) {
  return bytes ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : '';
}

function fileKind(contentType?: string) {
  return contentType === 'application/pdf'
    ? 'PDF'
    : contentType?.startsWith('image/')
      ? contentType.split('/')[1].toUpperCase().replace('JPEG', 'JPG')
      : 'FILE';
}

/**
 * Merchant application (Stitch "Merchant Onboarding" steps 1–4 and "Application Returned").
 * Answers are kept as a local draft so the merchant can stop and come back; a returned application
 * reopens with the reviewer's reason and the documents they flagged.
 */
export default function MerchantApplyPage() {
  const t = useTranslations('merchant.onboard');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const { me, status, ready } = useMerchantSession();
  const verification = me?.merchantVerification;
  const returned = status === 'rejected';
  const flagged = (verification?.flaggedDocuments ?? []) as DocType[];
  const loaded = useRef(false);
  const previousPaths = useRef<Partial<Record<DocType, string>>>({});
  const cancelled = useRef<Partial<Record<DocType, boolean>>>({});

  const [step, setStep] = useState(0);
  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [kind, setKind] = useState<Kind>('stay');
  const [subcity, setSubcity] = useState('Bole');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('+251 ');
  const [description, setDescription] = useState('');
  const [documents, setDocuments] = useState<Partial<Record<DocType, MerchantDocument>>>({});
  const [uploads, setUploads] = useState<Partial<Record<DocType, Upload>>>({});
  const [method, setMethod] = useState<PayoutMethod>('bank');
  const [bankName, setBankName] = useState(BANKS[0]);
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (status === 'pending') router.replace(`/${locale}/merchant/pending`);
    if (status === 'approved') router.replace(`/${locale}/merchant/welcome`);
  }, [ready, status, locale, router]);

  // Start from the saved draft, else from what was sent last time (a returned application).
  useEffect(() => {
    if (!ready || loaded.current || !me?.id) return;
    loaded.current = true;
    const app = verification?.application;
    let draft: Partial<Draft> | null = null;
    try {
      draft = JSON.parse(window.localStorage.getItem(draftKey(me.id)) ?? 'null');
    } catch {
      draft = null;
    }
    const source: Partial<Draft> = {
      legalName: app?.legalName ?? '',
      tradeName: app?.tradeName ?? '',
      // First application: start from what the merchant told us when registering.
      kind: app?.category
        ? app.category === 'restaurant'
          ? 'dine'
          : 'stay'
        : me.businessType === 'restaurant' || me.businessType === 'cafe'
          ? 'dine'
          : 'stay',
      subcity: app?.subcity ?? me.subcity ?? 'Bole',
      address: app?.address ?? '',
      phone: app?.phone ?? (me.phone ? `+251 ${me.phone.replace(/^\+251/, '')}` : '+251 '),
      description: app?.description ?? '',
      documents: Object.fromEntries((app?.documents ?? []).map((d) => [d.type, d])),
      method: (app?.payout?.method as PayoutMethod) ?? (app?.payout?.bankName === 'Telebirr' ? 'telebirr' : 'bank'),
      bankName: app?.payout?.bankName && app.payout.bankName !== 'Telebirr' ? app.payout.bankName : BANKS[0],
      accountName: app?.payout?.accountName ?? '',
      accountNumber: app?.payout?.accountNumber ?? '',
      ...(draft ?? {}),
    };
    previousPaths.current = Object.fromEntries((app?.documents ?? []).map((d) => [d.type, d.path]));
    setLegalName(source.legalName ?? '');
    setTradeName(source.tradeName ?? '');
    setKind(source.kind ?? 'stay');
    setSubcity(source.subcity ?? 'Bole');
    setAddress(source.address ?? '');
    setPhone(source.phone || '+251 ');
    setDescription(source.description ?? '');
    setDocuments(source.documents ?? {});
    setMethod(source.method ?? 'bank');
    setBankName(source.bankName ?? BANKS[0]);
    setAccountName(source.accountName ?? '');
    setAccountNumber(source.accountNumber ?? '');
    // A returned application opens on whatever the reviewer flagged.
    if (returned && flagged.length) setStep(1);
    else if (typeof draft?.step === 'number') setStep(Math.min(Math.max(draft.step, 0), 3));
  }, [ready, me, verification, returned, flagged.length]);

  function draft(): Draft {
    return {
      step,
      legalName,
      tradeName,
      kind,
      subcity,
      address,
      phone,
      description,
      documents,
      method,
      bankName,
      accountName,
      accountNumber,
    };
  }

  // Keep the draft as the merchant types, so closing the tab loses nothing.
  useEffect(() => {
    if (!loaded.current || !me?.id) return;
    window.localStorage.setItem(draftKey(me.id), JSON.stringify(draft()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    step,
    legalName,
    tradeName,
    kind,
    subcity,
    address,
    phone,
    description,
    documents,
    method,
    bankName,
    accountName,
    accountNumber,
  ]);

  useEffect(() => {
    if (step === 2 && !accountName && legalName) setAccountName(legalName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function saveForLater() {
    if (me?.id) window.localStorage.setItem(draftKey(me.id), JSON.stringify(draft()));
    setSaved(true);
    window.setTimeout(() => router.push(`/${locale}`), 900);
  }

  const needsReplacing = (type: DocType) =>
    returned && flagged.includes(type) && (!documents[type] || documents[type]?.path === previousPaths.current[type]);

  async function upload(type: DocType, file: File | undefined) {
    if (!file) return;
    if (!ACCEPT.includes(file.type)) {
      setUploads((u) => ({
        ...u,
        [type]: {
          fileName: file.name,
          errorKind: 'type',
          error: t('docs.errTypeBody', { name: file.name }),
        },
      }));
      return;
    }
    if (file.size > MAX_BYTES) {
      setUploads((u) => ({
        ...u,
        [type]: {
          fileName: file.name,
          errorKind: 'size',
          error: t('docs.errSizeBody', {
            name: file.name,
            size: megabytes(file.size),
          }),
        },
      }));
      return;
    }
    const token = getToken();
    if (!token) return router.push(`/${locale}/login?portal=merchant`);
    cancelled.current[type] = false;
    setUploads((u) => ({ ...u, [type]: { fileName: file.name, progress: 4 } }));
    // The API takes the file in one request; show steady progress while it travels.
    const timer = window.setInterval(() => {
      setUploads((u) => {
        const now = u[type];
        if (!now || now.progress === undefined) return u;
        return {
          ...u,
          [type]: {
            ...now,
            progress: Math.min(92, now.progress + Math.max(1, (92 - now.progress) / 8)),
          },
        };
      });
    }, 180);
    try {
      const doc = await api.uploadMerchantDocument(
        {
          type,
          fileName: file.name,
          contentType: file.type as 'application/pdf',
          dataBase64: await readBase64(file),
        },
        token,
      );
      if (cancelled.current[type]) return;
      setDocuments((current) => ({ ...current, [type]: doc }));
      setUploads((u) => ({ ...u, [type]: undefined }));
    } catch (err) {
      if (cancelled.current[type]) return;
      setUploads((u) => ({
        ...u,
        [type]: {
          fileName: file.name,
          errorKind: 'upload',
          error: err instanceof Error ? err.message : t('docs.errUpload'),
        },
      }));
    } finally {
      window.clearInterval(timer);
    }
  }

  function cancelUpload(type: DocType) {
    cancelled.current[type] = true;
    setUploads((u) => ({ ...u, [type]: undefined }));
  }

  const descriptionShort = description.trim().length < MIN_DESCRIPTION;
  const phoneBad = !PHONE.test(phone.replace(/[\s-]/g, ''));
  const accountBad =
    method === 'bank' ? !/^[0-9 -]{6,34}$/.test(accountNumber.trim()) : !PHONE.test(accountNumber.replace(/[\s-]/g, ''));
  const docsReady =
    DOC_TYPES.every((type) => documents[type] && !needsReplacing(type)) &&
    !DOC_TYPES.some((d) => uploads[d]?.progress !== undefined);

  function stepError(index: number): string {
    if (index === 0) {
      if (legalName.trim().length < 2) return t('errors.legalName');
      if (address.trim().length < 3) return t('errors.address');
      if (phoneBad) return t('errors.phone');
      if (descriptionShort) return t('errors.description', { min: MIN_DESCRIPTION });
    }
    if (index === 1 && !docsReady) return t('docs.needAll');
    if (index === 2) {
      if (accountName.trim().length < 2) return t('errors.accountName');
      if (accountBad) return method === 'bank' ? t('errors.accountNumber') : t('errors.wallet');
    }
    if (index === 3 && !confirmed) return t('errors.confirm');
    return '';
  }

  function goTo(index: number) {
    // Moving forward needs every earlier step to be complete.
    for (let i = 0; i < index; i += 1) {
      const problem = stepError(i);
      if (problem) {
        setStep(i);
        setTouched((tt) => ({ ...tt, [`s${i}`]: true }));
        setError(problem);
        return;
      }
    }
    setError('');
    setStep(index);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched((tt) => ({ ...tt, [`s${step}`]: true }));
    const problem = stepError(step);
    if (problem) return setError(problem);
    setError('');
    if (step < STEPS.length - 1) return goTo(step + 1);

    const token = getToken();
    if (!token) return router.push(`/${locale}/login?portal=merchant`);
    setSubmitting(true);
    try {
      await api.applyMerchant(
        {
          legalName: legalName.trim(),
          tradeName: tradeName.trim() || legalName.trim(),
          category: kind === 'dine' ? 'restaurant' : 'hotel',
          subcity,
          address: address.trim(),
          description: description.trim(),
          phone: phone.trim(),
          documents: DOC_TYPES.map((type) => documents[type]!).map(({ url: _url, ...doc }) => doc),
          payout: {
            method,
            bankName: method === 'telebirr' ? 'Telebirr' : bankName,
            accountName: accountName.trim(),
            accountNumber: accountNumber.trim(),
          },
        },
        token,
      );
      if (me?.id) window.localStorage.removeItem(draftKey(me.id));
      notifyMerchantChanged();
      router.push(`/${locale}/merchant/pending`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.submit'));
    } finally {
      setSubmitting(false);
    }
  }

  const showErrors = !!touched[`s${step}`];
  const stepState = (i: number) => {
    if (returned && i === 1 && flagged.length && !docsReady) return 'flag';
    if (i === step) return 'on';
    if (i < step) return 'done';
    return 'next';
  };

  const saveButton = (
    <button type="button" className="g-btn g-btn--ghost ob-hide-sm" style={{ height: 34 }} onClick={saveForLater}>
      {saved ? (
        <>
          <Icon name="check" />
          {t('saved')}
        </>
      ) : (
        t('saveLater')
      )}
    </button>
  );

  return (
    <OnboardingFrame action={saveButton} width={step === 2 ? 'wide' : 'narrow'}>
      {returned && (
        <div className="ob-banner" role="alert">
          <span className="ob-banner__icon">
            <Icon name="error" />
          </span>
          <div>
            <strong>
              {t('returned.title')} {verification?.reviewNote}
            </strong>
            <p>{t('returned.body')}</p>
          </div>
        </div>
      )}

      <ol className={`ob-steps${returned ? ' ob-steps--flat' : ''}`} aria-label={t('progress')}>
        {STEPS.map((key, i) => {
          const state = stepState(i);
          const label =
            state === 'flag'
              ? t('stepState.action')
              : state === 'done'
                ? t('stepState.done')
                : state === 'on'
                  ? t('stepState.current')
                  : i === STEPS.length - 1
                    ? t('stepState.final')
                    : returned
                      ? t('stepState.saved')
                      : t('stepState.next');
          return (
            <li key={key} className={`is-${state}`} aria-current={state === 'on' ? 'step' : undefined}>
              <button type="button" onClick={() => (i < step ? goTo(i) : undefined)} disabled={i >= step}>
                <span>{state === 'done' ? <Icon name="check" /> : i + 1}</span>
                <div>
                  <small>{label}</small>
                  <strong>
                    {i + 1}. {t(`steps.${key}`)}
                  </strong>
                </div>
              </button>
            </li>
          );
        })}
      </ol>

      <form onSubmit={onSubmit} noValidate>
        {step === 0 && (
          <section className="ob-card">
            <h1 className="ob-h1">{t('business.title')}</h1>
            <p className="ob-lead">{t('business.lead')}</p>
            <div className="ob-grid">
              <div className={`ob-field${showErrors && legalName.trim().length < 2 ? ' is-bad' : ''}`}>
                <label htmlFor="legalName">{t('business.legalName')}</label>
                <input
                  id="legalName"
                  className="g-input"
                  placeholder="Amana Hospitality PLC"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                />
              </div>
              <div className="ob-field">
                <label htmlFor="tradeName">{t('business.tradeName')}</label>
                <input
                  id="tradeName"
                  className="g-input"
                  placeholder="Amana Pension"
                  value={tradeName}
                  onChange={(e) => setTradeName(e.target.value)}
                />
              </div>
              <div className="ob-field ob-span">
                <span className="ob-label">{t('business.type')}</span>
                <div className="ob-types" role="radiogroup" aria-label={t('business.type')}>
                  {(['stay', 'dine'] as const).map((k) => (
                    <label key={k} className={`ob-type${kind === k ? ' is-on' : ''}`}>
                      <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />
                      <span className="ob-type__icon">
                        <Icon name={k === 'stay' ? 'bed' : 'restaurant'} />
                      </span>
                      <span>
                        <strong>{t(`business.${k}`)}</strong>
                        <small>{t(`business.${k}Sub`)}</small>
                      </span>
                      <span className="ob-type__tick">{kind === k && <Icon name="check_circle" />}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="ob-field">
                <label htmlFor="subcity">{t('business.subcity')}</label>
                <select id="subcity" className="g-select" value={subcity} onChange={(e) => setSubcity(e.target.value)}>
                  {SUBCITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className={`ob-field${showErrors && address.trim().length < 3 ? ' is-bad' : ''}`}>
                <label htmlFor="address">{t('business.address')}</label>
                <input
                  id="address"
                  className="g-input"
                  placeholder="Bole Medhanialem, House #412"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className={`ob-field ob-span ob-half${(showErrors || touched.phone) && phoneBad ? ' is-bad' : ''}`}>
                <label htmlFor="phone">{t('business.phone')}</label>
                <input
                  id="phone"
                  className="g-input"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => setTouched((tt) => ({ ...tt, phone: true }))}
                />
                {(showErrors || touched.phone) && phoneBad && (
                  <p className="ob-err">
                    <Icon name="error" />
                    {t('errors.phone')}
                  </p>
                )}
              </div>
              <div className={`ob-field ob-span${(showErrors || touched.description) && descriptionShort ? ' is-bad' : ''}`}>
                <label htmlFor="description">
                  {t('business.description')}
                  <span className="ob-count">
                    {t('business.count', {
                      count: description.trim().length,
                      min: MIN_DESCRIPTION,
                    })}
                  </span>
                </label>
                <textarea
                  id="description"
                  className="g-input"
                  placeholder={t('business.descriptionPh')}
                  value={description}
                  maxLength={1000}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => setTouched((tt) => ({ ...tt, description: true }))}
                />
                {(showErrors || touched.description) && descriptionShort && (
                  <p className="ob-err">
                    <Icon name="error" />
                    {t('errors.description', { min: MIN_DESCRIPTION })}
                  </p>
                )}
              </div>
            </div>
            {error && showErrors && !descriptionShort && !phoneBad && <FormError text={error} />}
            <div className="ob-actions" style={{ marginTop: 28 }}>
              <button type="button" className="g-btn g-btn--ghost" onClick={saveForLater}>
                {saved ? t('saved') : t('saveLater')}
              </button>
              <button type="submit" className="g-btn">
                {t('business.next')}
                <Icon name="arrow_forward" />
              </button>
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 16,
                alignItems: 'flex-end',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h1 className="ob-h1" style={{ fontSize: 22 }}>
                  {returned ? t('docs.titleReturned') : t('docs.title')}
                </h1>
                <p className="ob-lead">
                  {returned
                    ? t.rich('docs.leadReturned', {
                        name: tradeName || legalName,
                        place: `${subcity}, Addis Ababa`,
                        b: (chunks) => <strong style={{ color: 'var(--g-text)', fontWeight: 500 }}>{chunks}</strong>,
                      })
                    : t('docs.lead')}
                </p>
              </div>
              {returned && verification?.refId && <span className="ob-refchip">{t('appId', { id: verification.refId })}</span>}
            </div>
            <div className="ob-docs">
              {DOC_TYPES.map((type) => (
                <DocumentRow
                  key={type}
                  type={type}
                  doc={documents[type]}
                  upload={uploads[type]}
                  flaggedOld={needsReplacing(type) ? (documents[type] ?? null) : undefined}
                  reviewedOk={returned && !flagged.includes(type) && !!documents[type]}
                  onFile={(file) => void upload(type, file)}
                  onCancel={() => cancelUpload(type)}
                />
              ))}
            </div>
            <p className="ob-help" style={{ marginTop: 16 }}>
              {t('docs.rules')}
            </p>
            {error && showErrors && <FormError text={error} />}
            <div className="ob-actions ob-actions--bare">
              <button type="button" className="g-btn g-btn--ghost" onClick={() => goTo(0)}>
                <Icon name="arrow_back" />
                {t('docs.back')}
              </button>
              <div className="ob-actions__right">
                <button type="submit" className="g-btn ob-btn-off" disabled={!docsReady}>
                  {returned ? t('docs.nextReturned') : t('docs.next')}
                  <Icon name="arrow_forward" />
                </button>
                {!docsReady && <span>{t('docs.needAll')}</span>}
              </div>
            </div>
          </section>
        )}

        {step === 2 && (
          <div className="ob-split">
            <section className="ob-card" style={{ padding: 28 }}>
              <h1 className="ob-h1">{t('payout.title')}</h1>
              <p className="ob-lead">{t('payout.lead')}</p>
              <div className="ob-seg" role="tablist">
                {(['bank', 'telebirr'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={method === m}
                    className={method === m ? 'is-on' : ''}
                    onClick={() => {
                      setMethod(m);
                      setAccountNumber('');
                    }}
                  >
                    <Icon name={m === 'bank' ? 'account_balance' : 'smartphone'} />
                    {t(`payout.${m}`)}
                  </button>
                ))}
              </div>
              <div className="ob-stack">
                {method === 'bank' && (
                  <div className="ob-field">
                    <label htmlFor="bank">{t('payout.bankName')}</label>
                    <select
                      id="bank"
                      className="g-select"
                      style={{ height: 42 }}
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    >
                      {BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className={`ob-field${showErrors && accountName.trim().length < 2 ? ' is-bad' : ''}`}>
                  <label htmlFor="accountName">{t('payout.holder')}</label>
                  <input
                    id="accountName"
                    className="g-input"
                    style={{ height: 42 }}
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                  />
                  <p className="ob-help">{t('payout.holderHelp')}</p>
                </div>
                <div className={`ob-field${showErrors && accountBad ? ' is-bad' : ''}`}>
                  <label htmlFor="accountNumber">{method === 'bank' ? t('payout.number') : t('payout.wallet')}</label>
                  <input
                    id="accountNumber"
                    className="g-input"
                    style={{ height: 42 }}
                    inputMode={method === 'bank' ? 'numeric' : 'tel'}
                    placeholder={method === 'bank' ? '1000248591023' : '+251 91 234 5678'}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                  />
                </div>
              </div>
              {error && showErrors && <FormError text={error} />}
              <div className="ob-actions" style={{ marginTop: 20 }}>
                <button type="button" className="g-btn g-btn--ghost" onClick={() => goTo(1)}>
                  <Icon name="arrow_back" />
                  {t('back')}
                </button>
                <button type="submit" className="g-btn">
                  {t('payout.next')}
                  <Icon name="arrow_forward" />
                </button>
              </div>
            </section>
            <aside className="ob-side">
              <h3>
                <span className="ob-side__icon">
                  <Icon name="calendar_month" />
                </span>
                {t('payout.schedule')}
              </h3>
              <p>{t('payout.scheduleBody')}</p>
              <ul>
                <li>
                  <Icon name="verified_user" />
                  {t('payout.perk1')}
                </li>
                <li>
                  <Icon name="receipt_long" />
                  {t('payout.perk2')}
                </li>
              </ul>
            </aside>
          </div>
        )}

        {step === 3 && (
          <section>
            <h1 className="ob-h1 ob-h1--xl">{t('review.title')}</h1>
            <p className="ob-lead" style={{ fontSize: 15, marginBottom: 30 }}>
              {t('review.lead')}
            </p>

            <div className="ob-sum">
              <div className="ob-sum__head">
                <span className="ob-sum__icon">
                  <Icon name="domain" />
                </span>
                <div>
                  <h2>{t('review.business')}</h2>
                  <p>{t('review.businessSub')}</p>
                </div>
                <button type="button" className="ob-edit" onClick={() => goTo(0)}>
                  <Icon name="edit" />
                  {t('review.edit')}
                </button>
              </div>
              <div className="ob-kv">
                <div>
                  <small>{t('review.names')}</small>
                  <strong>{legalName}</strong>
                  <span>
                    {tradeName || legalName} · {t(`business.${kind}`)}
                  </span>
                </div>
                <div>
                  <small>{t('review.location')}</small>
                  <strong>{subcity}, Addis Ababa</strong>
                  <span>{address || 'Ethiopia'}</span>
                </div>
                <div>
                  <small>{t('review.phone')}</small>
                  <strong>{phone}</strong>
                  <span>{t('review.phoneSub')}</span>
                </div>
              </div>
            </div>

            <div className="ob-sum">
              <div className="ob-sum__head">
                <span className="ob-sum__icon">
                  <Icon name="description" />
                </span>
                <div>
                  <h2>{t('review.documents')}</h2>
                  <p>{t('review.documentsSub')}</p>
                </div>
                <button type="button" className="ob-edit" onClick={() => goTo(1)}>
                  <Icon name="edit" />
                  {t('review.edit')}
                </button>
              </div>
              <div className="ob-docchips">
                {DOC_TYPES.map((type) => (
                  <div key={type}>
                    <Icon name={DOC_ICONS[type]} />
                    {t(`docs.short.${type}`)}
                    <span className="g-pill g-pill--ok">
                      <Icon name="check_circle" />
                      {t('docs.uploaded')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="ob-sum">
              <div className="ob-sum__head">
                <span className="ob-sum__icon">
                  <Icon name={method === 'bank' ? 'account_balance' : 'smartphone'} />
                </span>
                <div>
                  <h2>{t('review.payout')}</h2>
                  <p>{method === 'bank' ? t('review.payoutBank') : t('review.payoutWallet')}</p>
                </div>
                <button type="button" className="ob-edit" onClick={() => goTo(2)}>
                  <Icon name="edit" />
                  {t('review.edit')}
                </button>
              </div>
              <div className="ob-bankrow">
                <strong>{method === 'bank' ? bankShort(bankName) : 'Telebirr'}</strong>
                <i>·</i>
                <span>{accountNumber}</span>
                <small>{method === 'bank' ? bankName.replace(/ \(.*\)$/, '') : accountName}</small>
              </div>
            </div>

            <div className="ob-sum ob-confirm">
              <label>
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                {t('review.confirm')}
              </label>
              <div className="ob-confirm__foot">
                <span>{t('review.eta')}</span>
                <button type="submit" className="g-btn" disabled={!confirmed || submitting}>
                  {submitting ? t('review.submitting') : returned ? t('review.resubmit') : t('review.submit')}
                </button>
              </div>
              {error && <FormError text={error} />}
            </div>
          </section>
        )}
      </form>
    </OnboardingFrame>
  );
}

function bankShort(name: string) {
  const match = /\(([^)]+)\)/.exec(name);
  if (match) return match[1];
  return name
    .split(' ')
    .filter((w) => /^[A-Z]/.test(w) && w !== 'of')
    .map((w) => w[0])
    .join('');
}

function FormError({ text }: { text: string }) {
  return (
    <p className="g-alert g-alert--error" role="alert" style={{ marginTop: 18 }}>
      <Icon name="error" />
      {text}
    </p>
  );
}

function DocumentRow({
  type,
  doc,
  upload,
  flaggedOld,
  reviewedOk,
  onFile,
  onCancel,
}: {
  type: DocType;
  doc?: MerchantDocument;
  upload?: Upload;
  /** Set when the reviewer flagged this document and it has not been replaced yet. */
  flaggedOld?: MerchantDocument | null;
  reviewedOk?: boolean;
  onFile: (file: File | undefined) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('merchant.onboard.docs');
  const { locale } = useParams<{ locale: string }>();
  const inputId = `doc-${type}`;
  const picker = (label: string, icon: string, className: string) => (
    <label className={`${className} ob-file-btn`} htmlFor={inputId}>
      <Icon name={icon} />
      {label}
      <input
        id={inputId}
        type="file"
        accept={ACCEPT.join(',')}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </label>
  );

  if (upload?.progress !== undefined) {
    return (
      <div className="ob-doc">
        <span className="ob-doc__icon">
          <Icon name="upload_file" />
        </span>
        <div>
          <h3>{t(`names.${type}`)}</h3>
          <p>{upload.fileName}</p>
        </div>
        <div className="ob-doc__right">
          <span className="ob-doc__pct">{t('uploading', { pct: Math.round(upload.progress) })}</span>
          <button type="button" className="ob-x" onClick={onCancel} aria-label={t('cancel')}>
            <Icon name="close" />
          </button>
        </div>
        <div className="ob-doc__bar">
          <span style={{ width: `${upload.progress}%` }} />
        </div>
      </div>
    );
  }

  if (upload?.error) {
    return (
      <div className="ob-docfail">
        <div className="ob-docfail__head">
          <div>
            <small>{t('requiredN', { n: DOC_ORDER.indexOf(type) + 1 })}</small>
            <h3>{t(`names.${type}`)}</h3>
          </div>
          <span className="ob-docfail__pill">
            <Icon name="error" />
            {t('failed')}
          </span>
        </div>
        <div className="ob-docfail__zone" role="alert">
          <span className="ob-docfail__icon">
            <Icon
              name={upload.errorKind === 'type' ? 'description' : upload.errorKind === 'size' ? 'upload_file' : 'cloud_off'}
            />
          </span>
          <h4>{t(`failTitle.${upload.errorKind ?? 'upload'}`)}</h4>
          <p>{upload.error}</p>
          {picker(
            t(`failAction.${upload.errorKind ?? 'upload'}`),
            upload.errorKind === 'type' ? 'upload' : 'refresh',
            'g-btn ob-docfail__btn',
          )}
        </div>
      </div>
    );
  }

  if (flaggedOld !== undefined) {
    return (
      <div className="ob-doc is-flag">
        <span className="ob-doc__icon">
          <Icon name={DOC_ICONS[type]} />
        </span>
        <div>
          <h3>
            {t(`short.${type}`)}
            <span className="g-pill g-pill--danger">
              <Icon name="warning" />
              {t('replaceRequired')}
            </span>
          </h3>
          {flaggedOld && (
            <p>
              {t('previous')} <span style={{ color: 'var(--g-text)' }}>{flaggedOld.fileName}</span>
              {flaggedOld.uploadedAt ? ` · ${formatEthiopian(flaggedOld.uploadedAt.slice(0, 10), locale)}` : ''}
            </p>
          )}
          <p className="ob-doc__error">{t('replaceHint')}</p>
        </div>
        <div className="ob-doc__right">{picker(t('replace'), 'upload_file', 'g-btn ob-btn-red')}</div>
      </div>
    );
  }

  if (doc) {
    return (
      <div className="ob-doc">
        <span className="ob-doc__icon ob-doc__icon--file">
          <Icon name="description" />
          <small>{fileKind(doc.contentType)}</small>
        </span>
        <div>
          <h3>
            {t(`names.${type}`)}
            <span className="g-pill g-pill--ok">
              <Icon name="check_circle" />
              {t('uploaded')}
            </span>
          </h3>
          <p className="ob-doc__file">{doc.fileName}</p>
          <p>
            {megabytes(doc.size)} • {t('kind', { kind: fileKind(doc.contentType) })}
            {reviewedOk ? ` · ${t('verified')}` : ''}
          </p>
        </div>
        <div className="ob-doc__right">{picker(t('replace'), 'swap_horiz', 'g-btn g-btn--ghost')}</div>
      </div>
    );
  }

  return (
    <div className="ob-doc">
      <span className="ob-doc__icon">
        <Icon name="upload" />
      </span>
      <div>
        <h3>{t(`names.${type}`)}</h3>
        <p>{t(`hints.${type}`)}</p>
      </div>
      <div className="ob-doc__right">{picker(t('choose'), 'upload_file', 'g-btn')}</div>
    </div>
  );
}
