'use client';

import type { RoomStatus } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LockCountdown } from '@/components/LockCountdown';
import { api, getToken } from '@/lib/api-client';

type PaymentMethod = 'telebirr' | 'mpesa' | 'ethiopay' | 'card';

const LOCAL_METHODS: PaymentMethod[] = ['telebirr', 'mpesa', 'ethiopay'];
const INTL_METHODS: PaymentMethod[] = ['card'];

const METHOD_ICONS: Record<PaymentMethod, string> = {
  telebirr: '📱',
  mpesa: '💚',
  ethiopay: '🏦',
  card: '💳',
};

interface PaymentFlowProps {
  lockId: string;
  lockExpiresAt: string;
  amount: number;
  room: RoomStatus;
  propertyName?: string;
  checkIn?: string;
  checkOut?: string;
  onExpired?: () => void;
  onSuccess?: (bookingId: string) => void;
}

export function PaymentFlow({
  lockId,
  lockExpiresAt,
  amount,
  room,
  propertyName,
  checkIn,
  checkOut,
  onExpired,
  onSuccess,
}: PaymentFlowProps) {
  const t = useTranslations('payment');
  const [method, setMethod] = useState<PaymentMethod>('telebirr');
  const [payerName, setPayerName] = useState('');
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'select' | 'processing' | 'success' | 'failed'>('select');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState('');

  // Same formula as the API's priceReservation (nights × price for a stay, once for a table); the
  // server's figure from initiatePayment is what is charged.
  const nights = Math.max(1, Math.ceil((Date.parse(checkOut ?? '') - Date.parse(checkIn ?? '')) / 86_400_000) || 1);
  const subtotal = amount * nights;
  const serviceFee = Math.round(subtotal * 0.07);
  const vat = Math.round((subtotal + serviceFee) * 0.15);
  const total = subtotal + serviceFee + vat;
  const usdApprox = Math.round(total / 57.5);

  async function handlePay() {
    const token = getToken();
    if (!token) {
      setError('Please log in first');
      return;
    }

    setStep('processing');
    setError('');

    try {
      const payment = await api.initiatePayment(
        { lockId, paymentMethod: method, amount: total, currency: 'ETB' },
        token,
      );
      if (!payment.paymentId) throw new Error('Payment failed');
      setInstructions(payment.instructions ?? '');

      await new Promise((r) => setTimeout(r, 1500));

      const confirmed = await api.mockConfirmPayment(payment.paymentId, token, 'success');
      if (confirmed.status === 'completed') {
        const booking = await api.confirmBooking(lockId, payment.paymentId, token);
        setStep('success');
        if (booking.bookingId) onSuccess?.(booking.bookingId);
      } else {
        setStep('failed');
      }
    } catch (err) {
      setStep('failed');
      setError(err instanceof Error ? err.message : 'Payment failed');
    }
  }

  if (step === 'success') {
    return (
      <div className="card alert--success" style={{ padding: '2rem', gridColumn: '1 / -1' }}>
        <p className="section-label">Confirmed</p>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: '0.5rem' }}>
          {t('success')}
        </h2>
        <p className="text-muted">
          {propertyName && `${propertyName} · `}
          {room.name} — {total.toLocaleString()} ETB
        </p>
      </div>
    );
  }

  if (step === 'failed') {
    return (
      <div className="card" style={{ borderColor: 'rgba(239, 68, 68, 0.4)', padding: '2rem', gridColumn: '1 / -1' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: 'var(--error)' }}>
          {t('failed')}
        </h2>
        {error && <div className="alert alert--error mt-1">{error}</div>}
        <button className="btn mt-2" type="button" onClick={() => setStep('select')}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <div>
        <div className="banner banner--timer">
          <span aria-hidden>⏱</span>
          <LockCountdown expiresAt={lockExpiresAt} onExpired={onExpired} inline />
        </div>
        <div className="banner banner--demo">
          <span aria-hidden>ℹ</span>
          {t('mockNotice')}
        </div>

        <h2 className="page-title" style={{ fontSize: '1.5rem' }}>
          {t('paymentMethod')}
        </h2>

        <p className="section-label mt-2">{t('localProviders')}</p>
        <div className="payment-methods">
          {LOCAL_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              className={`payment-method ${method === m ? 'is-selected' : ''}`}
              onClick={() => setMethod(m)}
              disabled={step === 'processing'}
            >
              <span className="payment-method__icon" aria-hidden>
                {METHOD_ICONS[m]}
              </span>
              {t(`methods.${m}`)}
            </button>
          ))}
        </div>

        <p className="section-label">{t('intlProviders')}</p>
        <div className="payment-methods payment-methods--intl">
          {INTL_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              className={`payment-method ${method === m ? 'is-selected' : ''}`}
              onClick={() => setMethod(m)}
              disabled={step === 'processing'}
            >
              <span className="payment-method__icon" aria-hidden>
                {METHOD_ICONS[m]}
              </span>
              {t(`methods.${m}`)}
            </button>
          ))}
        </div>

        <div className="grid mt-2" style={{ gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="field">
            <label htmlFor="payerName">{t('payerName')}</label>
            <input
              id="payerName"
              className="input"
              placeholder={t('payerNamePlaceholder')}
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="phone">{t('phone')}</label>
            <input
              id="phone"
              className="input"
              placeholder="+251 …"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>

        {instructions && step === 'processing' && (
          <p className="text-muted mt-2" style={{ fontSize: '0.88rem' }}>
            {instructions}
          </p>
        )}

        {error && <div className="alert alert--error mt-2">{error}</div>}
      </div>

      <aside className="card summary-card card--glass">
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 600 }}>
          {t('bookingSummary')}
        </h3>
        <div className="summary-card__thumb" aria-hidden />
        <p style={{ fontWeight: 600, fontFamily: 'var(--font-display)' }}>{propertyName ?? room.name}</p>
        <p className="text-muted" style={{ fontSize: '0.85rem' }}>
          Addis Ababa, Ethiopia
        </p>
        {checkIn && checkOut && (
          <p className="text-muted mt-1" style={{ fontSize: '0.85rem' }}>
            {checkIn} → {checkOut}
          </p>
        )}
        <p className="text-muted" style={{ fontSize: '0.85rem' }}>
          {room.name}
        </p>

        <div className="mt-2">
          <div className="summary-row">
            <span>
              {t('ratePerNight')}
              {nights > 1 && ` × ${nights}`}
            </span>
            <span>{subtotal.toLocaleString()} ETB</span>
          </div>
          <div className="summary-row">
            <span>{t('serviceFee')}</span>
            <span>{serviceFee.toLocaleString()} ETB</span>
          </div>
          <div className="summary-row">
            <span>{t('vat')}</span>
            <span>{vat.toLocaleString()} ETB</span>
          </div>
          <div className="summary-row summary-row--total">
            <span>{t('total')}</span>
            <span>{total.toLocaleString()} ETB</span>
          </div>
          <p className="text-muted" style={{ fontSize: '0.78rem', textAlign: 'right', marginTop: '0.25rem' }}>
            {t('usdApprox', { amount: usdApprox })}
          </p>
        </div>

        <button className="btn btn--block mt-2" type="button" onClick={handlePay} disabled={step === 'processing'}>
          {step === 'processing' ? t('processing') : `${t('confirmPay')} →`}
        </button>
      </aside>
    </>
  );
}
