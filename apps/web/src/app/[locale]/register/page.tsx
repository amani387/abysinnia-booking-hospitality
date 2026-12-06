'use client';

import type { RegisterRequest } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import {
  Alert,
  Brand,
  PasswordInput,
  PasswordStrength,
  continueHref,
  ethiopianMobile,
  passwordOk,
} from '@/components/auth/authUi';
import { SUBCITIES } from '@/components/GuestLanding';
import { Icon } from '@/components/guest/ui';
import { ApiError, api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';

type Role = 'guest' | 'merchant';
type BusinessType = NonNullable<RegisterRequest['businessType']>;
const BUSINESS_TYPES: BusinessType[] = ['hotel', 'pension', 'restaurant', 'cafe', 'both'];
type Errors = Partial<Record<'fullName' | 'email' | 'phone' | 'password' | 'confirm' | 'businessType' | 'subcity' | 'terms', string>>;

function Register() {
  const t = useTranslations('auth.register');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const { onLogin } = useAuth();
  const next = params.get('next');

  const [role, setRole] = useState<Role>('guest');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [language, setLanguage] = useState<'en' | 'am'>(locale === 'am' ? 'am' : 'en');
  const [businessType, setBusinessType] = useState<BusinessType | ''>('');
  const [subcity, setSubcity] = useState('');
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [emailTaken, setEmailTaken] = useState(false);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (params.get('portal') === 'merchant') setRole('merchant');
  }, [params]);

  const merchant = role === 'merchant';

  function validate(): Errors {
    const e: Errors = {};
    if (fullName.trim().length < 2) e.fullName = t('err.fullName');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = t('err.email');
    if ((merchant || phone.trim()) && !ethiopianMobile(phone)) e.phone = merchant && !phone.trim() ? t('err.phoneRequired') : t('err.phone');
    if (!passwordOk(password)) e.password = t('err.password');
    if (!merchant && confirm !== password) e.confirm = t('err.confirm');
    if (merchant && !businessType) e.businessType = t('err.businessType');
    if (merchant && !subcity) e.subcity = t('err.subcity');
    if (!terms) e.terms = t('err.terms');
    return e;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setFormError('');
    setEmailTaken(false);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body: RegisterRequest = {
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        role,
        acceptTerms: true,
        preferredLanguage: language,
        ...(ethiopianMobile(phone) ? { phone: ethiopianMobile(phone)! } : {}),
        ...(merchant ? { businessType: businessType as BusinessType, subcity } : {}),
      };
      const result = await api.register(body);
      const after = merchant ? `/${locale}/merchant/apply` : next;
      if (result.verification) {
        if (result.verification.devCode) sessionStorage.setItem('ab.devCode', result.verification.devCode);
        const q = new URLSearchParams({ email: body.email, ...(after ? { next: after } : {}) });
        router.push(`/${language === locale ? locale : language}/verify-email?${q}`);
        return;
      }
      // Server without the verification step: sign straight in.
      const tokens = await api.login(body.email, password, { portal: role });
      if (tokens.accessToken) onLogin(tokens.accessToken, body.email);
      router.push(continueHref(locale, after));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_TAKEN') {
        setEmailTaken(true);
        setErrors((e) => ({ ...e, email: t('err.taken') }));
      } else if (err instanceof ApiError && err.status === 400 && err.message.toLowerCase().includes('validation')) {
        setFormError(t('err.invalid'));
      } else {
        setFormError(err instanceof Error ? err.message : t('err.failed'));
      }
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (key: keyof Errors) =>
    errors[key] && (
      <p className="au-err" id={`rg-${key}-err`}>
        <Icon name="error" />
        <span>
          {errors[key]}
          {key === 'email' && emailTaken && (
            <>
              {' — '}
              <Link href={`/${locale}/login${merchant ? '?portal=merchant' : ''}`}>{t('signInInstead')}</Link>
            </>
          )}
        </span>
      </p>
    );

  const roleTabs = (inline?: boolean) => (
    <div className={`au-roles${inline ? ' au-roles--inline' : ''}`} role="tablist" aria-label={t('roleLabel')}>
      {(['guest', 'merchant'] as const).map((r) => (
        <button
          key={r}
          type="button"
          role="tab"
          aria-selected={role === r}
          onClick={() => {
            setRole(r);
            setErrors({});
          }}
        >
          {t(r)}
        </button>
      ))}
    </div>
  );

  const nameField = (
    <div className="au-field">
      <label htmlFor="rg-name">
        <span>
          {merchant ? t('ownerName') : t('fullName')}
          {merchant && <span className="au-req"> *</span>}
        </span>
      </label>
      <div className={`au-input${errors.fullName ? ' is-bad' : ''}`}>
        <input
          id="rg-name"
          autoComplete="name"
          placeholder={merchant ? t('ownerPlaceholder') : t('namePlaceholder')}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          aria-invalid={!!errors.fullName}
        />
      </div>
      {fieldError('fullName')}
    </div>
  );
  const emailField = (
    <div className="au-field">
      <label htmlFor="rg-email">
        <span>
          {merchant ? t('workEmail') : t('email')}
          {merchant && <span className="au-req"> *</span>}
        </span>
      </label>
      <div className={`au-input${errors.email ? ' is-bad' : ''}`}>
        <input
          id="rg-email"
          type="email"
          autoComplete="email"
          placeholder={merchant ? 'dawit@venue-addis.com' : 'selam@example.com'}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!errors.email}
        />
        {errors.email && <Icon name="error" className="au-input__alert" />}
      </div>
      {fieldError('email')}
    </div>
  );
  const phoneField = (
    <div className="au-field">
      <label htmlFor="rg-phone">
        <span>
          {t('phone')}
          {merchant ? <span className="au-req"> *</span> : <small> {t('optional')}</small>}
        </span>
        {!merchant && <small>{t('phoneWhy')}</small>}
      </label>
      <div className={`au-input${errors.phone ? ' is-bad' : ''}`}>
        <span className="au-input__prefix">+251</span>
        <input
          id="rg-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="91 123 4567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={!!errors.phone}
        />
      </div>
      {fieldError('phone')}
    </div>
  );
  const passwordField = (
    <div className="au-field">
      <label htmlFor="rg-password">
        <span>
          {t('password')}
          {merchant && <span className="au-req"> *</span>}
        </span>
      </label>
      <PasswordInput
        id="rg-password"
        label={t('password')}
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        placeholder={merchant ? t('passwordMin') : undefined}
        bad={!!errors.password}
      />
      {merchant ? (
        <>
          <PasswordStrength value={password} bars={4} rules={false} />
          <span className="au-help">{t('passwordHelp')}</span>
        </>
      ) : (
        <PasswordStrength value={password} />
      )}
    </div>
  );
  const termsField = (
    <div>
      <label className="au-check">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} aria-invalid={!!errors.terms} />
        <span>
          {merchant
            ? t.rich('merchantTerms', { a: (c) => <Link href={`/${locale}`}>{c}</Link> })
            : t.rich('terms', {
                terms: (c) => <Link href={`/${locale}`}>{c}</Link>,
                privacy: (c) => <Link href={`/${locale}`}>{c}</Link>,
              })}
        </span>
      </label>
      {fieldError('terms')}
    </div>
  );

  if (merchant) {
    return (
      <div className="g-app au-page">
        <header className="au-mhead">
          <Brand />
          <span>
            {t('alreadyPartner')}
            <Link href={`/${locale}/login?portal=merchant`}>{t('signIn')}</Link>
          </span>
        </header>
        <div className="au-split" style={{ paddingTop: 28 }}>
          <aside className="au-mpanel">
            <span className="au-mpanel__chip">
              <Icon name="storefront" />
              {t('mChip')}
            </span>
            <h1>{t('mTitle')}</h1>
            <p>{t('mBody')}</p>
            <ul className="au-mpoints">
              {(['floor', 'payouts', 'badge'] as const).map((k, i) => (
                <li key={k}>
                  <span className="au-mpoints__icon">
                    <Icon name={['stairs', 'payments', 'verified_user'][i]!} />
                  </span>
                  <div>
                    <strong>{t(`mPoints.${k}.title`)}</strong>
                    <small>{t(`mPoints.${k}.body`)}</small>
                  </div>
                </li>
              ))}
            </ul>
            <div className="au-mphoto">
              <img src="/brand/merchant.jpg" alt="" />
              <div className="au-mphoto__bar">
                <span>{t('mTrusted')}</span>
                <span>
                  <Icon name="check_circle" />
                  {t('verified')}
                </span>
              </div>
            </div>
          </aside>

          <div className="au-card au-mcard">
            {roleTabs(true)}
            <div className="au-head">
              <h1>{t('mFormTitle')}</h1>
              <p>{t('mFormSub')}</p>
            </div>
            {formError && (
              <Alert tone="error" icon="error">
                {formError}
              </Alert>
            )}
            <form className="au-form" onSubmit={onSubmit} noValidate>
              <div className="au-grid2">
                {nameField}
                {emailField}
              </div>
              <div className="au-grid2">
                {phoneField}
                <div className="au-field">
                  <label htmlFor="rg-type">
                    <span>
                      {t('businessType')}
                      <span className="au-req"> *</span>
                    </span>
                  </label>
                  <div className={`au-input${errors.businessType ? ' is-bad' : ''}`}>
                    <select id="rg-type" value={businessType} onChange={(e) => setBusinessType(e.target.value as BusinessType)}>
                      <option value="">{t('selectType')}</option>
                      {BUSINESS_TYPES.map((b) => (
                        <option key={b} value={b}>
                          {t(`types.${b}`)}
                        </option>
                      ))}
                    </select>
                    <Icon name="expand_more" className="au-input__chev" />
                  </div>
                  {fieldError('businessType')}
                </div>
              </div>
              <div className="au-field">
                <label htmlFor="rg-subcity">
                  <span>
                    {t('subcity')}
                    <span className="au-req"> *</span>
                  </span>
                </label>
                <div className={`au-input${errors.subcity ? ' is-bad' : ''}`}>
                  <select id="rg-subcity" value={subcity} onChange={(e) => setSubcity(e.target.value)}>
                    <option value="">{t('selectSubcity')}</option>
                    {SUBCITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <Icon name="expand_more" className="au-input__chev" />
                </div>
                {fieldError('subcity')}
              </div>
              {passwordField}
              {fieldError('password')}
              {termsField}
              <button type="submit" className="g-btn g-btn--lg au-submit" disabled={busy}>
                {busy ? t('creating') : t('mSubmit')}
                {!busy && <Icon name="arrow_forward" />}
              </button>
            </form>
            <div className="au-sep" />
            <section className="au-next" aria-label={t('nextTitle')}>
              <h2>{t('nextTitle')}</h2>
              <ol>
                {(['account', 'details', 'review', 'live'] as const).map((k, i) => (
                  <li key={k} className={i === 0 ? 'is-on' : ''}>
                    <span className="au-next__num">{i + 1}</span>
                    {i === 0 && <span className="au-next__now">{t('current')}</span>}
                    <div>{t(`next.${k}`)}</div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="g-app au-page">
      <div className="au-split au-split--full">
        <aside className="au-photo au-photo--tall">
          <img src="/brand/register.jpg" alt="" />
          <Brand light />
          <div>
            <blockquote className="au-quote">
              <p>{t('quote')}</p>
              <footer>{t('quoteBy')}</footer>
            </blockquote>
            <ul className="au-points au-points--rich">
              {(['verified', 'pricing', 'holds'] as const).map((k, i) => (
                <li key={k}>
                  <span className="au-points__icon">
                    <Icon name={['verified_user', 'payments', 'bolt'][i]!} />
                  </span>
                  <div>
                    <strong>{t(`points.${k}.title`)}</strong>
                    <small>{t(`points.${k}.body`)}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <div className="au-side">
          <div className="au-card" style={{ maxWidth: 448, padding: 34 }}>
            <div className="au-head">
              <h1>{t('title')}</h1>
              <p>{t('subtitle')}</p>
            </div>
            {roleTabs()}
            {formError && (
              <Alert tone="error" icon="error">
                {formError}
              </Alert>
            )}
            <form className="au-form" onSubmit={onSubmit} noValidate>
              {nameField}
              {emailField}
              {phoneField}
              {passwordField}
              {fieldError('password')}
              <div className="au-field">
                <label htmlFor="rg-confirm">{t('confirm')}</label>
                <PasswordInput
                  id="rg-confirm"
                  label={t('confirm')}
                  value={confirm}
                  onChange={setConfirm}
                  autoComplete="new-password"
                  placeholder={t('confirmPlaceholder')}
                  bad={!!errors.confirm}
                />
                {fieldError('confirm')}
              </div>
              <div className="au-field">
                <span className="au-label">{t('language')}</span>
                <div className="au-choice" role="radiogroup" aria-label={t('language')}>
                  {(['en', 'am'] as const).map((l) => (
                    <label key={l} className={language === l ? 'is-on' : ''}>
                      <input type="radio" name="lang" checked={language === l} onChange={() => setLanguage(l)} />
                      {l === 'en' ? 'English' : 'አማርኛ'}
                    </label>
                  ))}
                </div>
              </div>
              {termsField}
              <button type="submit" className="g-btn g-btn--lg au-submit" disabled={busy}>
                {busy ? t('creating') : t('submit')}
              </button>
            </form>
            <div className="au-foot au-foot--plain">
              <span>
                {t('haveAccount')} <Link href={`/${locale}/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>{t('signIn')}</Link>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="g-app au-page" />}>
      <Register />
    </Suspense>
  );
}
