'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { etb } from '@/lib/guestFormat';

export function Icon({ name, fill, className }: { name: string; fill?: boolean; className?: string }) {
  return (
    <span className={`msi${fill ? ' msi--fill' : ''}${className ? ` ${className}` : ''}`} aria-hidden>
      {name}
    </span>
  );
}

export function VerifiedBadge({ float, label }: { float?: boolean; label: string }) {
  return (
    <span className={`g-verified${float ? ' g-verified--float' : ''}`}>
      <Icon name="verified_user" />
      {label}
    </span>
  );
}

export type SpotState = 'free' | 'held' | 'booked' | 'sel' | 'offline';

/** Status is always icon + label, never colour alone. */
export function SpotPill({ state }: { state: SpotState }) {
  const t = useTranslations('guest.venue');
  const map: Record<SpotState, { cls: string; icon: string; label: string }> = {
    free: { cls: 'g-pill--ok', icon: 'check_circle', label: t('free') },
    held: { cls: 'g-pill--held', icon: 'schedule', label: t('held') },
    booked: { cls: 'g-pill--booked', icon: 'lock', label: t('booked') },
    sel: { cls: 'g-pill--sel', icon: 'radio_button_checked', label: t('selected') },
    offline: { cls: 'g-pill--booked', icon: 'block', label: t('offline') },
  };
  const p = map[state];
  return (
    <span className={`g-pill ${p.cls}`}>
      <Icon name={p.icon} />
      {p.label}
    </span>
  );
}

export type Breakdown = { units: number; subtotal: number; serviceFee: number; vat: number; total: number };

export function PriceRows({ line, price, totalLabel }: { line: string; price: Breakdown; totalLabel?: string }) {
  const t = useTranslations('guest.venue');
  return (
    <div className="g-price">
      <div className="g-price__row">
        <span>{line}</span>
        <span>{etb(price.subtotal)}</span>
      </div>
      <div className="g-price__row">
        <span>{t('serviceFee')}</span>
        <span>{etb(price.serviceFee)}</span>
      </div>
      <div className="g-price__row">
        <span>{t('vat')}</span>
        <span>{etb(price.vat)}</span>
      </div>
      <div className="g-price__row g-price__row--total">
        <span>{totalLabel ?? t('total')}</span>
        <span>{etb(price.total)}</span>
      </div>
    </div>
  );
}

function remaining(expiresAt: string): number {
  return Math.max(0, Date.parse(expiresAt) - Date.now());
}

function mmss(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Live countdown for a reservation hold; calls onExpired once when it reaches zero. */
export function useHoldTimer(expiresAt: string | null, onExpired?: () => void) {
  const [ms, setMs] = useState(() => (expiresAt ? remaining(expiresAt) : 0));
  const fired = useRef(false);
  const cb = useRef(onExpired);
  cb.current = onExpired;

  useEffect(() => {
    fired.current = false;
    if (!expiresAt) return;
    const tick = () => {
      const left = remaining(expiresAt);
      setMs(left);
      if (left <= 0 && !fired.current) {
        fired.current = true;
        cb.current?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  return { ms, label: mmss(ms), expired: !!expiresAt && ms <= 0 };
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: string;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="g-empty">
      <Icon name={icon} />
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}
