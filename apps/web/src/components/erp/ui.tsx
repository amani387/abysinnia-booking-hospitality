'use client';

import type { ReviewEvent } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';

export function formatDate(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "3h ago", "2d ago": how long something has been waiting. */
export function age(iso?: string) {
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function formatBytes(size?: number) {
  if (!size) return '';
  return size < 1024 * 1024 ? `${Math.round(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function StatusPill({ status, label }: { status: string; label: string }) {
  return <span className={`erp-pill erp-pill--${status}`}>{label}</span>;
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="erp-panel__body" aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="erp-skeleton" style={{ width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <div className="erp-empty">
      <strong>{title}</strong>
      {body}
    </div>
  );
}

/** Audit trail of an application: who submitted, who decided, and why. */
export function ReviewTimeline({ events }: { events: ReviewEvent[] }) {
  const t = useTranslations('erp.history');
  return (
    <ol className="erp-timeline">
      {events.map((event, i) => (
        <li key={`${event.at}-${i}`} className={`is-${event.action}`}>
          <strong>{t(event.action ?? 'submitted')}</strong>
          <small>
            {formatDateTime(event.at)}
            {event.by && ` · ${event.by}`}
          </small>
          {event.note && <blockquote>{event.note}</blockquote>}
        </li>
      ))}
    </ol>
  );
}
