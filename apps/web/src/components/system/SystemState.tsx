'use client';

import { Icon } from '@/components/guest/ui';
import './system.css';

export type SystemKind = 'notFound' | 'server' | 'session' | 'forbidden';

const CHIP_ICON: Record<SystemKind, string> = {
  notFound: 'location_off',
  server: 'cloud_off',
  session: 'schedule',
  forbidden: 'lock',
};

/** Warm, simple illustrations: a coffee pot, a woven pattern, an hourglass and a closed door. */
function Art({ kind }: { kind: SystemKind }) {
  const common = { viewBox: '0 0 320 140', role: 'img' as const, 'aria-hidden': true };
  if (kind === 'notFound')
    return (
      <svg {...common}>
        <rect x="0" y="0" width="320" height="140" fill="#fdeee6" />
        <rect x="0" y="104" width="320" height="36" fill="#f4d9c8" />
        <rect x="200" y="22" width="86" height="8" rx="4" fill="#e2b79b" />
        <circle cx="216" cy="16" r="7" fill="#c9774a" />
        <circle cx="240" cy="14" r="9" fill="#b45309" opacity="0.8" />
        <path d="M120 104c-18 0-26-16-22-34 3-14 14-22 28-22h4c14 0 25 8 28 22 4 18-4 34-22 34z" fill="#3b2a22" />
        <path d="M128 48c-2-10 2-20 10-24" stroke="#3b2a22" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M152 62c14-6 22 2 22 12" stroke="#3b2a22" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M96 74c-10 0-14-10-8-16" stroke="#3b2a22" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M134 22c4-8 0-12 4-18M146 24c4-8 0-12 4-18" stroke="#c9a48e" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <rect x="188" y="88" width="64" height="16" rx="4" fill="#9a4708" />
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={198 + i * 15} cy="84" r="5" fill="#fff" stroke="#c9774a" strokeWidth="2" />
        ))}
      </svg>
    );
  if (kind === 'server')
    return (
      <svg {...common}>
        <rect x="0" y="0" width="320" height="140" fill="#fbf4ef" />
        <g transform="translate(220 70)" stroke="#c9774a" fill="none" strokeWidth="1.6">
          {[18, 34, 50].map((r) => (
            <circle key={r} r={r} strokeDasharray={r === 34 ? '4 5' : undefined} />
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            const r = (n: number) => n.toFixed(2);
            return <path key={i} d={`M${r(Math.cos(a) * 18)} ${r(Math.sin(a) * 18)}L${r(Math.cos(a) * 50)} ${r(Math.sin(a) * 50)}`} />;
          })}
          <rect x="-8" y="-8" width="16" height="16" transform="rotate(45)" fill="#fdeee6" />
        </g>
        <text x="34" y="62" fontSize="17" fontWeight="600" fill="#9a4708" fontFamily="Inter, sans-serif">
          System hiccup
        </text>
        <rect x="34" y="72" width="104" height="5" rx="2.5" fill="#e8d5c9" />
        <rect x="34" y="82" width="80" height="5" rx="2.5" fill="#e8d5c9" />
        <rect x="34" y="96" width="34" height="12" rx="3" fill="#b45309" />
      </svg>
    );
  if (kind === 'session')
    return (
      <svg {...common}>
        <rect x="0" y="0" width="320" height="140" fill="#f8ede4" />
        <rect x="0" y="108" width="320" height="32" fill="#ecd3bd" />
        <rect x="118" y="20" width="46" height="8" rx="3" fill="#8a6a2b" />
        <rect x="118" y="104" width="46" height="8" rx="3" fill="#8a6a2b" />
        <path d="M124 28c0 22 34 26 34 38s-34 16-34 38h34c0-22-34-26-34-38s34-16 34-38z" fill="#fff" opacity="0.85" stroke="#d6c4b4" />
        <path d="M130 96c6-10 16-10 22 0v6h-22z" fill="#e0a64c" />
        <path d="M134 40h14c-2 8-12 10-7 18-4-6-5-12-7-18z" fill="#e0a64c" />
        <circle cx="206" cy="102" r="7" fill="none" stroke="#b08a3a" strokeWidth="3" />
        <path d="M213 102h26M231 102v6M237 102v5" stroke="#b08a3a" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="0" y="0" width="320" height="140" fill="#f6ece3" />
      <rect x="0" y="116" width="320" height="24" fill="#e9dccf" />
      <rect x="124" y="20" width="72" height="96" fill="#5b3a26" />
      <rect x="130" y="26" width="28" height="40" fill="#6d4630" />
      <rect x="162" y="26" width="28" height="40" fill="#6d4630" />
      <rect x="130" y="70" width="28" height="40" fill="#6d4630" />
      <rect x="162" y="70" width="28" height="40" fill="#6d4630" />
      <circle cx="184" cy="70" r="2.5" fill="#d9b26a" />
      <path d="M70 116V86M70 92l-10-10M70 98l10-10" stroke="#6f8a5a" strokeWidth="3" strokeLinecap="round" />
      <path d="M58 116h24l-4-14H62z" fill="#b8643a" />
      <path d="M244 116c0-18 22-18 22 0z" fill="#a85a32" />
      <path d="M250 98h10" stroke="#a85a32" strokeWidth="3" />
    </svg>
  );
}

export function SystemState({
  kind,
  chip,
  tag,
  title,
  body,
  actions,
}: {
  kind: SystemKind;
  chip: string;
  tag: string;
  title: string;
  body: string;
  actions: React.ReactNode;
}) {
  return (
    <section className={`sys-card sys-card--${kind}`} aria-labelledby={`sys-${kind}`}>
      <div className="sys-card__top">
        <span className="sys-chip">
          <Icon name={CHIP_ICON[kind]} />
          {chip}
        </span>
        <span className="sys-tag">{tag}</span>
      </div>
      <div className="sys-art">
        <Art kind={kind} />
      </div>
      <h1 id={`sys-${kind}`}>{title}</h1>
      <p>{body}</p>
      <div className="sys-actions">{actions}</div>
    </section>
  );
}
