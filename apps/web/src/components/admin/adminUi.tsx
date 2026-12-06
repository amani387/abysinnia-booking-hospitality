'use client';

import type { MerchantDocument, ReviewEvent } from '@ethiopia-booking/api-types';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import { formatEthiopian } from '@/lib/ethiopianDate';
import { TableSkeletonRows } from '@/components/system/Skeletons';

export type DocType = 'tradeLicense' | 'tinCertificate' | 'ownerId';
export const REQUIRED_DOCS: DocType[] = ['tradeLicense', 'tinCertificate', 'ownerId'];
export const APPLICATION_SLA_HOURS = 48;
export const LISTING_SLA_HOURS = 24;
export const DOC_ICONS: Record<DocType, string> = { tradeLicense: 'description', tinCertificate: 'receipt_long', ownerId: 'badge' };
export type DocMark = 'ok' | 'flag';

const loc = (locale: string) => (locale === 'am' ? 'am-ET' : 'en-US');

/** "Dec 7, 2026" and "Hidar 28, 2019 EC" for one timestamp. */
export function bothDates(iso: string | undefined, locale: string) {
  if (!iso) return { greg: '—', ec: '' };
  const date = new Date(iso);
  return {
    greg: date.toLocaleDateString(loc(locale), { month: 'short', day: 'numeric', year: 'numeric' }),
    ec: formatEthiopian(date, locale),
    time: date.toLocaleTimeString(loc(locale), { hour: 'numeric', minute: '2-digit' }),
  };
}

/** "Dec 7, 2026 (Hidar 28, 2019 EC) · 10:16 AM" */
export function stampLine(iso: string | undefined, locale: string) {
  const d = bothDates(iso, locale);
  return iso ? `${d.greg} (${d.ec}) · ${d.time}` : '—';
}

export function formatSize(size?: number) {
  if (!size) return '';
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export type Sla = { tone: 'done' | 'track' | 'due' | 'today' | 'late'; hours: number };

/** Review deadline: applications get 48 h, listing versions 24 h. */
export function slaFor(submittedAt: string | undefined, open: boolean, targetHours: number): Sla {
  if (!open) return { tone: 'done', hours: 0 };
  if (!submittedAt) return { tone: 'track', hours: targetHours };
  const left = Math.round((new Date(submittedAt).getTime() + targetHours * 3_600_000 - Date.now()) / 3_600_000);
  if (left < 0) return { tone: 'late', hours: -left };
  if (left <= 6) return { tone: 'today', hours: left };
  if (left <= 24) return { tone: 'due', hours: left };
  return { tone: 'track', hours: left };
}

export function SlaText({ sla }: { sla: Sla }) {
  const t = useTranslations('admin.sla');
  const cls = sla.tone === 'late' ? 'is-late' : sla.tone === 'due' || sla.tone === 'today' ? 'is-due' : '';
  return <span className={`ad-sla ${cls}`}>{t(sla.tone, { hours: sla.hours })}</span>;
}

export function Skeleton({ rows = 5, columns }: { rows?: number; columns?: string[] }) {
  if (columns)
    return (
      <div style={{ overflowX: 'auto' }} aria-busy>
        <table className="ad-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <TableSkeletonRows rows={rows} cols={columns.length} />
          </tbody>
        </table>
      </div>
    );
  return (
    <div style={{ padding: 18, display: 'grid', gap: 14 }} aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ad-skel" style={{ width: `${92 - (i % 3) * 14}%`, height: 16 }} />
      ))}
    </div>
  );
}

export function Modal({
  children,
  onClose,
  wide,
  labelledBy,
}: {
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
  labelledBy: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="ad-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ad-modal__box${wide ? ' ad-modal__box--wide' : ''}`} role="dialog" aria-modal aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}

/** Reject / return with a reason chip, a note the merchant sees, and (for applications) the documents to replace. */
export function RejectModal({
  title,
  reasons,
  initialReason,
  initialNote = '',
  docs,
  initialFlagged = [],
  confirmLabel,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  reasons: string[];
  initialReason?: string;
  initialNote?: string;
  docs?: DocType[];
  initialFlagged?: DocType[];
  confirmLabel: string;
  busy?: boolean;
  error?: string;
  onConfirm: (reason: string, flagged: DocType[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.reject');
  const td = useTranslations('admin.docs');
  const [reason, setReason] = useState(initialReason ?? reasons[0] ?? '');
  const [note, setNote] = useState(initialNote);
  const [flagged, setFlagged] = useState<DocType[]>(initialFlagged);
  const min = 20;
  const length = note.trim().length;
  const text = reason ? `${reason}. ${note.trim()}` : note.trim();

  return (
    <Modal onClose={onClose} labelledBy="ad-reject-title">
      <div className="ad-modal__head" style={{ alignItems: 'center' }}>
        <span className="ad-modal__mark">
          <Icon name="gavel" />
        </span>
        <h2 id="ad-reject-title">{title}</h2>
        <button type="button" className="ad-modal__x" onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </button>
      </div>
      <div className="ad-modal__body">
        <span className="ad-label">{t('primary')}</span>
        <div className="ad-chips" role="radiogroup" aria-label={t('primary')}>
          {reasons.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} className={`ad-chip${reason === r ? ' is-on' : ''}`} onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        {docs && docs.length > 0 && (
          <div className="ad-flagged">
            <span className="ad-label">{t('replace')}</span>
            {docs.map((d) => (
              <label key={d} className="ad-check">
                <input
                  type="checkbox"
                  checked={flagged.includes(d)}
                  onChange={(e) => setFlagged((f) => (e.target.checked ? [...f, d] : f.filter((x) => x !== d)))}
                />
                {td(d)}
              </label>
            ))}
          </div>
        )}
        <label className="ad-label" htmlFor="ad-reject-note">
          {t('note')}
        </label>
        <textarea
          id="ad-reject-note"
          className="ad-textarea"
          style={{ minHeight: 94 }}
          placeholder={t('placeholder')}
          value={note}
          maxLength={900}
          onChange={(e) => setNote(e.target.value)}
          autoFocus
        />
        <div className={`ad-counter${length >= min ? ' is-ok' : ''}`}>{t('counter', { min, count: length })}</div>
        {error && (
          <div className="ad-alert" role="alert" style={{ margin: '14px 0 0' }}>
            <Icon name="error" />
            {error}
          </div>
        )}
      </div>
      <div className="ad-modal__foot">
        <button type="button" className="ad-btn ad-btn--lg" onClick={onClose} disabled={busy}>
          {t('cancel')}
        </button>
        <button type="button" className="ad-btn ad-btn--lg ad-btn--red" disabled={busy || length < min} onClick={() => onConfirm(text, flagged)}>
          {busy ? t('saving') : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/** Full-size look at one uploaded document, with zoom and a per-document decision. */
export function DocPreviewModal({
  docs,
  index,
  marks,
  onIndex,
  onMark,
  onClose,
  readOnly,
}: {
  docs: Array<{ type: DocType; doc?: MerchantDocument }>;
  index: number;
  marks: Partial<Record<DocType, DocMark>>;
  onIndex: (i: number) => void;
  onMark: (type: DocType, mark: DocMark) => void;
  onClose: () => void;
  readOnly?: boolean;
}) {
  const t = useTranslations('admin.preview');
  const td = useTranslations('admin.docs');
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(false);
  const current = docs[index];
  const doc = current?.doc;
  const isPdf = doc?.contentType === 'application/pdf' || doc?.fileName?.toLowerCase().endsWith('.pdf');
  useEffect(() => {
    setZoom(1);
    setFit(false);
  }, [index]);
  if (!current) return null;
  const mark = marks[current.type];

  return (
    <Modal onClose={onClose} wide labelledBy="ad-preview-title">
      <div className="ad-modal__head">
        <div>
          <h2 id="ad-preview-title">{td(current.type)}</h2>
          <p>{doc ? [doc.fileName, formatSize(doc.size)].filter(Boolean).join(' · ') : t('missing')}</p>
        </div>
        <button type="button" className="ad-modal__x" onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </button>
      </div>
      <div className="ad-viewer-tools">
        <button type="button" className="ad-btn" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label={t('zoomOut')} disabled={isPdf}>
          <Icon name="zoom_out" />
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" className="ad-btn" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label={t('zoomIn')} disabled={isPdf}>
          <Icon name="zoom_in" />
        </button>
        <span className="ad-sep" aria-hidden />
        <button type="button" className={`ad-btn${fit ? ' is-on' : ''}`} onClick={() => (setFit((f) => !f), setZoom(1))} disabled={isPdf}>
          <Icon name="fit_width" />
          {t('fit')}
        </button>
        {doc?.url && (
          <a className="ad-btn" href={doc.url} target="_blank" rel="noreferrer" download={doc.fileName} style={{ marginLeft: 'auto' }}>
            <Icon name="download" />
            {isPdf ? t('downloadPdf') : t('download')}
          </a>
        )}
      </div>
      <div className="ad-viewer">
        {!doc ? (
          <div className="ad-viewer__none">{t('missing')}</div>
        ) : !doc.url ? (
          <div className="ad-viewer__none">{t('noLink')}</div>
        ) : isPdf ? (
          <iframe src={doc.url} title={td(current.type)} />
        ) : (
          <div className="ad-viewer__page" style={{ transform: `scale(${zoom})`, width: fit ? '100%' : 'auto' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={doc.url} alt={td(current.type)} style={fit ? { width: '100%', maxWidth: 'none' } : { maxHeight: 400, maxWidth: '100%', width: 'auto', objectFit: 'contain' }} />
          </div>
        )}
      </div>
      <div className="ad-modal__foot ad-modal__foot--split">
        <div>
          {t('count', { index: index + 1, total: docs.length })}
          <button type="button" className="ad-btn" onClick={() => onIndex(index - 1)} disabled={index === 0}>
            <Icon name="chevron_left" />
            {t('previous')}
          </button>
          <button type="button" className="ad-btn" onClick={() => onIndex(index + 1)} disabled={index >= docs.length - 1}>
            {t('next')}
            <Icon name="chevron_right" />
          </button>
        </div>
        {!readOnly && doc && (
          <div>
            <button type="button" className={`ad-btn ad-btn--lg ad-btn--redline${mark === 'flag' ? ' is-on' : ''}`} onClick={() => onMark(current.type, 'flag')}>
              <Icon name="flag" />
              {mark === 'flag' ? t('flagged') : t('flag')}
            </button>
            <button type="button" className="ad-btn ad-btn--lg ad-btn--ok" onClick={() => onMark(current.type, 'ok')}>
              <Icon name="check_circle" />
              {mark === 'ok' ? t('approved') : t('approve')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Decision history, newest first. */
export function HistoryList({ events, locale }: { events: ReviewEvent[]; locale: string }) {
  const t = useTranslations('admin.history');
  const ordered = [...events].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  if (!ordered.length) return <p style={{ margin: 0, fontSize: 13, color: 'var(--g-muted)' }}>{t('empty')}</p>;
  return (
    <ul className="ad-hist">
      {ordered.map((e, i) => (
        <li key={`${e.at}-${i}`} className={e.action === 'approved' ? 'is-ok' : e.action === 'rejected' ? 'is-bad' : i === 0 ? 'is-on' : ''}>
          <small>{stampLine(e.at, locale)}</small>
          <strong>
            {t(e.version ? `${e.action ?? 'submitted'}Version` : (e.action ?? 'submitted'), { by: e.by ?? t('someone'), version: e.version ?? 0 })}
          </strong>
          {e.note && <p>{e.note}</p>}
        </li>
      ))}
    </ul>
  );
}
