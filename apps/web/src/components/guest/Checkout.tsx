'use client';

import type { PropertyDetail, RoomStatus } from '@ethiopia-booking/api-types';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useState } from 'react';
import { GuestChrome } from '@/components/GuestChrome';
import { Icon, PriceRows, VerifiedBadge, type Breakdown } from '@/components/guest/ui';
import { useMerchantSession } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';
import { ecRange, formatRange, freeCancellationUntil } from '@/lib/guestFormat';

type Method = 'telebirr' | 'mpesa' | 'ethiopay' | 'card';
const METHODS: Method[] = ['telebirr', 'mpesa', 'ethiopay', 'card'];

const PHONE = /^(?:\+?251|0)?[79]\d{8}$/;

type CheckoutProps = {
  property: PropertyDetail;
  room: RoomStatus;
  checkIn: string;
  checkOut: string;
  guests: number;
  price: Breakdown;
  lockId: string;
  holdLabel: string;
  expired: boolean;
  onBack: () => void;
  onSuccess: (bookingId: string) => void;
};

export function Checkout({
  property,
  room,
  checkIn,
  checkOut,
  guests,
  price,
  lockId,
  holdLabel,
  expired,
  onBack,
  onSuccess,
}: CheckoutProps) {
  const t = useTranslations('guest.checkout');
  const tv = useTranslations('guest.venue');
  const { locale } = useParams<{ locale: string }>();
  const { me } = useMerchantSession();
  const kind = property.category === 'dine' ? 'dine' : 'stay';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+251 ');
  const [method, setMethod] = useState<Method>('telebirr');
  const [touched, setTouched] = useState(false);
  const [paying, setPaying] = useState(false);
  const [failed, setFailed] = useState('');
  const [failedMethod, setFailedMethod] = useState<Method | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (me?.fullName && !name) setName(me.fullName);
  }, [me, name]);

  const nameOk = name.trim().length >= 3;
  const phoneOk = PHONE.test(phone.replace(/[\s-]/g, ''));
  const methodName = t(`methods.${method}`);
  const freeUntil = freeCancellationUntil(`${checkIn}T14:00:00Z`, property.cancellationPolicy);

  async function pay(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!nameOk || !phoneOk || expired) return;
    const token = getToken();
    if (!token) return;
    setPaying(true);
    setFailed('');
    setFailedMethod(null);
    try {
      const payment = await api.initiatePayment({ lockId, paymentMethod: method, currency: 'ETB' }, token);
      if (!payment.paymentId) throw new Error(t('failedBody'));
      // The wallet asks the guest to approve on their phone; show that while we wait for it.
      setPending(true);
      const confirmed = await api.mockConfirmPayment(payment.paymentId, token, 'success');
      if (confirmed.status !== 'completed') throw new Error(t('failedBody'));
      const booking = await api.confirmBooking(lockId, payment.paymentId, token);
      if (!booking.bookingId) throw new Error(t('failedBody'));
      onSuccess(booking.bookingId);
    } catch (err) {
      setFailed(err instanceof Error ? err.message : t('failedBody'));
      setFailedMethod(method);
      setPaying(false);
      setPending(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const bar = (
    <>
      <div className="g-subbar">
        <div className="g-wrap g-subbar__inner">
          <button type="button" className="g-back" onClick={onBack} style={{ border: 0, background: 'none', cursor: 'pointer' }}>
            <Icon name="arrow_back" />
            {t('back')}
          </button>
          <div className="g-subbar__title">
            <h1>{t('title', { name: property.name ?? '' })}</h1>
          </div>
        </div>
      </div>
      <div className={`g-hold g-hold--bar${expired ? ' g-hold--expired' : ''}`} role="timer" aria-live="polite">
        <Icon name={expired ? 'timer_off' : 'schedule'} />
        <span>{expired ? t('expired') : t('held', { spot: room.name ?? '', time: holdLabel })}</span>
      </div>
    </>
  );

  return (
    <GuestChrome bar={bar}>
      <form className="g-wrap g-checkout" onSubmit={pay} noValidate>
        <div style={{ display: 'grid', gap: 20 }}>
          {failed && failedMethod && !expired && (
            <section className="g-payfail" role="alert">
              <span className="g-payfail__icon">
                <Icon name="error" />
              </span>
              <div>
                <h2>{t('failedTitle')}</h2>
                <p>
                  {t.rich('failedLead', { method: t(`methods.${failedMethod}`), time: holdLabel, b: (c) => <strong>{c}</strong> })}
                </p>
                <p className="g-payfail__why">{failed}</p>
                <div className="g-payfail__actions">
                  <button type="submit" className="g-btn" disabled={paying}>
                    <Icon name="refresh" />
                    {t('retryWith', { method: t(`methods.${failedMethod}`) })}
                  </button>
                  <button
                    type="button"
                    className="g-btn g-btn--ghost"
                    onClick={() => {
                      const next = METHODS.find((m) => m !== failedMethod) ?? failedMethod;
                      setMethod(next);
                      document.getElementById('co-methods')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                  >
                    {t('switchTo', { methods: METHODS.filter((m) => m !== failedMethod).map((m) => t(`methods.${m}`)).join(t('or')) })}
                  </button>
                </div>
              </div>
            </section>
          )}
          {pending && (
            <section className="g-paypending" role="status" aria-live="polite">
              <span className="g-paypending__spin" aria-hidden />
              <div>
                <h2>{t('pendingTitle')}</h2>
                <p>{t('pendingBody', { method: methodName, phone: phone.trim() })}</p>
              </div>
            </section>
          )}
          <section className="g-card g-card__body">
            <div className="g-checkout__head">
              <h2>{t('contact')}</h2>
              <small>{t('required')}</small>
            </div>
            <div className="g-form-grid">
              <div>
                <label className="g-label" htmlFor="co-name">
                  {t('fullName')}
                </label>
                <input
                  id="co-name"
                  className="g-input"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={touched && !nameOk}
                />
                {touched && !nameOk && <p className="g-hint" style={{ color: 'var(--g-danger)' }}>{t('nameError')}</p>}
              </div>
              <div>
                <label className="g-label" htmlFor="co-phone">
                  {t('phone')}
                </label>
                <input
                  id="co-phone"
                  className="g-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={touched && !phoneOk}
                />
                {touched && !phoneOk ? (
                  <p className="g-hint" style={{ color: 'var(--g-danger)' }}>{t('phoneError')}</p>
                ) : (
                  <p className="g-hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Icon name="sms" />
                    {t('phoneHint')}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="g-card g-card__body" id="co-methods">
            <div className="g-checkout__head">
              <h2>{t('method')}</h2>
              <small>
                <Icon name="lock" />
                {t('encrypted')}
              </small>
            </div>
            <div className="g-pay" role="radiogroup" aria-label={t('method')}>
              {METHODS.map((m) => (
                <label key={m} className={method === m ? 'is-on' : ''}>
                  <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} />
                  <span>
                    <strong>{t(`methods.${m}`)}</strong>
                    <small>{t(`methods.${m}Sub`)}</small>
                  </span>
                  {m === failedMethod ? (
                    <span className="g-pill g-pill--danger">{t('lastDeclined')}</span>
                  ) : (
                    m === 'telebirr' && <span className="g-pill">{t('recommended')}</span>
                  )}
                </label>
              ))}
            </div>
            <p className="g-hint" style={{ marginTop: 14 }}>
              {t('demo')}
            </p>
          </section>
        </div>

        <aside className="g-venue__side">
          <section className="g-card g-card__body">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
              <div>
                <h2 className="g-side-title">{property.name}</h2>
                <p className="g-side-sub" style={{ marginBottom: 0 }}>
                  {room.name}
                  {room.layout?.area && !room.name?.startsWith(room.layout.area) ? ` · ${room.layout.area}` : ''}
                </p>
              </div>
              <VerifiedBadge label={tv('verified')} />
            </div>
            <div className="g-summary-meta">
              <Icon name="calendar_month" />
              <span>
                {formatRange(checkIn, kind === 'stay' ? checkOut : checkIn, locale)} /{' '}
                {ecRange(checkIn, kind === 'stay' ? checkOut : checkIn, locale)}
                {kind === 'stay' && ` · ${t('nights', { count: price.units })}`} · {t('guests', { count: guests })}
              </span>
            </div>
            <div className="g-checkout__head" style={{ marginBottom: 8 }}>
              <strong>{tv('breakdown')}</strong>
              <small style={{ color: 'var(--g-ok)', fontWeight: 600 }}>{tv('nothingAdded')}</small>
            </div>
            <PriceRows
              price={price}
              line={
                kind === 'stay'
                  ? tv('lineStay', { spot: room.name ?? '', nights: price.units, rate: `${(room.price ?? 0).toLocaleString('en-US')} ETB` })
                  : tv('lineDine', { spot: room.name ?? '' })
              }
            />
            <div className={`g-alert ${freeUntil ? 'g-alert--ok' : 'g-alert--info'}`} style={{ margin: '16px 0' }}>
              <Icon name={freeUntil ? 'event_available' : 'info'} />
              <span>
                {tv('policyText', { policy: property.cancellationPolicy ?? 'flexible' })}
                {freeUntil && (
                  <>
                    <br />
                    <strong>
                      {freeUntil.toLocaleString(locale === 'am' ? 'am-ET' : 'en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'UTC',
                      })}
                    </strong>
                  </>
                )}
              </span>
            </div>
            {failed && !failedMethod && (
              <div className="g-alert g-alert--error" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="error" />
                <span>
                  <strong>{t('failed')}</strong>
                  <br />
                  {failed}
                </span>
              </div>
            )}
            <button type="submit" className="g-btn g-btn--lg g-btn--block" disabled={paying || expired}>
              <Icon name="lock" />
              {paying ? t('paying') : t('pay', { total: `${price.total.toLocaleString('en-US')} ETB`, method: methodName })}
            </button>
          </section>
        </aside>
      </form>
    </GuestChrome>
  );
}
