'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import '@/components/guest/guest.css';
import './auth.css';

// ---------------------------------------------------------------- validation

/** "91 234 5678", "0912345678", "+251912345678" → "+251912345678"; anything else → null. */
export function ethiopianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^251/, '').replace(/^0/, '');
  return /^[79]\d{8}$/.test(digits) ? `+251${digits}` : null;
}

export const PASSWORD_RULES = [
  { key: 'length', test: (p: string) => p.length >= 8 },
  { key: 'upper', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'number', test: (p: string) => /\d/.test(p) },
] as const;

/** 0 empty, 1 weak, 2 fair, 3 good, 4 strong. */
export function passwordLevel(p: string): 0 | 1 | 2 | 3 | 4 {
  if (!p) return 0;
  const passed = PASSWORD_RULES.filter((r) => r.test(p)).length;
  if (passed < 3) return passed <= 1 ? 1 : 2;
  return p.length >= 12 || /[^A-Za-z0-9]/.test(p) ? 4 : 3;
}

export const passwordOk = (p: string) => PASSWORD_RULES.every((r) => r.test(p));

// ---------------------------------------------------------------- pieces

export function Alert({
  tone,
  icon,
  title,
  children,
}: {
  tone: 'error' | 'warn' | 'info' | 'ok';
  icon: string;
  title?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className={`au-alert au-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={icon} />
      <div>
        {title && <strong>{title}</strong>}
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  autoComplete,
  bad,
  label,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete: string;
  bad?: boolean;
  label: string;
}) {
  const t = useTranslations('auth.ui');
  const [shown, setShown] = useState(false);
  return (
    <div className={`au-input${bad ? ' is-bad' : ''}`}>
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={bad || undefined}
        aria-label={label}
      />
      <button type="button" className="au-input__btn" onClick={() => setShown((s) => !s)} aria-label={shown ? t('hide') : t('show')}>
        <Icon name={shown ? 'visibility_off' : 'visibility'} />
      </button>
    </div>
  );
}

/** Bars + label + the rules checklist, as in the register designs. */
export function PasswordStrength({ value, bars = 3, rules = true }: { value: string; bars?: number; rules?: boolean }) {
  const t = useTranslations('auth.ui');
  const level = passwordLevel(value);
  const shown = bars === 4 ? level : Math.min(level, 3);
  return (
    <>
      <div className="au-strength" data-level={shown} style={{ ['--n' as string]: bars }} aria-hidden>
        {Array.from({ length: bars }, (_, i) => (
          <span key={i} />
        ))}
      </div>
      {value && (
        <div className="au-strength__row" data-level={level}>
          <span>{level <= 1 ? t('weakLead') : level === 2 ? t('fairLead') : t('strongLead')}</span>
          <span>{t(`level${level}`)}</span>
        </div>
      )}
      {rules && (
        <ul className="au-rules">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(value);
            return (
              <li key={r.key} className={ok ? 'is-ok' : ''}>
                <Icon name={ok ? 'check_circle' : 'radio_button_unchecked'} />
                {t(`rule.${r.key}`)}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Six boxes; typing advances, backspace goes back, pasting fills all. */
export function CodeInput({
  value,
  onChange,
  bad,
  small,
  label,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  bad?: boolean;
  small?: boolean;
  label: string;
  autoFocus?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');
  const set = (next: string) => onChange(next.replace(/\D/g, '').slice(0, 6));
  return (
    <div className={`au-code${bad ? ' is-bad' : ''}${small ? ' au-code--sm' : ''}`} role="group" aria-label={label}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          value={d}
          placeholder="·"
          autoFocus={autoFocus && i === 0}
          aria-label={`${label} ${i + 1}`}
          onChange={(e) => {
            const typed = e.target.value.replace(/\D/g, '');
            if (!typed) return;
            if (typed.length > 1) {
              set(value.slice(0, i) + typed);
              refs.current[Math.min(5, i + typed.length)]?.focus();
              return;
            }
            const arr = digits.slice();
            arr[i] = typed;
            set(arr.join(''));
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace') {
              e.preventDefault();
              const arr = digits.slice();
              if (arr[i]) arr[i] = '';
              else if (i > 0) {
                arr[i - 1] = '';
                refs.current[i - 1]?.focus();
              }
              set(arr.join(''));
            } else if (e.key === 'ArrowLeft') refs.current[i - 1]?.focus();
            else if (e.key === 'ArrowRight') refs.current[i + 1]?.focus();
          }}
        />
      ))}
    </div>
  );
}

/** Seconds left until `until` (ms epoch); 0 when passed. */
export function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [until]);
  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function LangPill() {
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const other = locale === 'am' ? 'en' : 'am';
  const base = pathname.replace(new RegExp(`^/${locale}`), `/${other}`);
  // The query (e.g. ?token=, ?email=) is read after mount so server and client render the same href.
  const [search, setSearch] = useState('');
  useEffect(() => setSearch(window.location.search), [pathname]);
  const href = `${base}${search}`;
  return (
    <Link href={href} className="au-lang" lang={other}>
      <Icon name="translate" />
      EN / አማ
    </Link>
  );
}

export function Brand({ light }: { light?: boolean }) {
  const { locale } = useParams<{ locale: string }>();
  return (
    <Link href={`/${locale}`} className="au-brand" style={light ? undefined : { color: 'var(--g-text)' }}>
      <span className="au-brand__mark">
        <Icon name="apartment" />
      </span>
      Abyssinia Booking
    </Link>
  );
}

/** Where to go after any successful sign-in: /continue decides (admin, merchant status, held spot, next). */
export function continueHref(locale: string, next?: string | null) {
  const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : '';
  return `/${locale}/continue${safe ? `?next=${encodeURIComponent(safe)}` : ''}`;
}
