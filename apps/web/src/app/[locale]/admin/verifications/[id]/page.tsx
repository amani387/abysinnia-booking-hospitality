'use client';

import type { AdminVerificationDetail } from '@ethiopia-booking/api-types';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminLayout, notifyReviewChanged } from '@/components/admin/AdminLayout';
import {
  APPLICATION_SLA_HOURS,
  DOC_ICONS,
  DocPreviewModal,
  HistoryList,
  REQUIRED_DOCS,
  RejectModal,
  Skeleton,
  bothDates,
  formatSize,
  slaFor,
  stampLine,
  type DocMark,
  type DocType,
} from '@/components/admin/adminUi';
import { Icon } from '@/components/guest/ui';
import { notifyMerchantChanged } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';

const CHECKS = ['details', 'documents', 'payout'] as const;

function mask(value?: string) {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length > 4 ? `****${digits.slice(-6)}` : value ?? '—';
}

/** Loose comparison: "Amana Hospitality PLC" vs "AMANA HOSPITALITY P.L.C." */
function sameName(a?: string, b?: string) {
  const norm = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9ሀ-፿]/g, '');
  return !!a && !!b && (norm(a) === norm(b) || norm(a).includes(norm(b)) || norm(b).includes(norm(a)));
}

export default function AdminVerificationReviewPage() {
  const t = useTranslations('admin.review');
  const tq = useTranslations('admin.queue');
  const td = useTranslations('admin.docs');
  const { locale, id } = useParams<{ locale: string; id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<AdminVerificationDetail | null>(null);
  const [error, setError] = useState('');
  const [queue, setQueue] = useState<string[]>([]);
  const [marks, setMarks] = useState<Partial<Record<DocType, DocMark>>>({});
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showAccount, setShowAccount] = useState(false);
  const reasons = t.raw('reasons') as string[];

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setError('');
    try {
      const [d, pending] = await Promise.all([
        api.getAdminVerification(id, token),
        api.listAdminVerifications(token, 'pending').catch(() => []),
      ]);
      setDetail(d);
      setQueue(
        [...pending]
          .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
          .map((r) => r.verificationId!)
          .filter(Boolean),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('loadFailed'));
    }
  }, [id, t]);

  useEffect(() => {
    setDetail(null);
    setMarks({});
    setChecks({});
    setReason('');
    setNotes('');
    setShowAccount(false);
    void load();
  }, [load]);

  const docs = useMemo(
    () => REQUIRED_DOCS.map((type) => ({ type, doc: detail?.application?.documents?.find((d) => d.type === type) })),
    [detail],
  );
  const pending = detail?.status === 'pending';
  const app = detail?.application;
  const payout = app?.payout;
  const payoutMatch = sameName(payout?.accountName, app?.legalName) || sameName(payout?.accountName, detail?.fullName);
  const uploaded = docs.filter((d) => d.doc).length;
  const flagged = docs.filter((d) => marks[d.type] === 'flag').map((d) => d.type);
  const allChecked = CHECKS.every((c) => checks[c]);
  const canApprove = pending && allChecked && !flagged.length && uploaded === REQUIRED_DOCS.length && !acting;
  const at = queue.indexOf(id);
  const prevId = at > 0 ? queue[at - 1] : undefined;
  const nextId = at >= 0 ? queue[at + 1] : queue[0] !== id ? queue[0] : undefined;
  const lastDecision = [...(detail?.history ?? [])].reverse().find((e) => e.action === 'approved' || e.action === 'rejected');
  const go = (target?: string) => target && router.push(`/${locale}/admin/verifications/${target}`);

  function mark(type: DocType, value: DocMark) {
    setMarks((m) => ({ ...m, [type]: m[type] === value ? undefined : value }));
  }

  async function approve() {
    const token = getToken();
    if (!token || !detail?.verificationId) return;
    setActing(true);
    setActionError('');
    try {
      await api.approveVerification(detail.verificationId, token, notes);
      notifyReviewChanged();
      notifyMerchantChanged();
      const after = queue.filter((q) => q !== id);
      if (after.length) go(after[Math.min(Math.max(at, 0), after.length - 1)]);
      else router.push(`/${locale}/admin/verifications`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('actionFailed'));
      void load();
    } finally {
      setActing(false);
    }
  }

  async function reject(text: string, docsToReplace: DocType[]) {
    const token = getToken();
    if (!token || !detail?.verificationId) return;
    setActing(true);
    setActionError('');
    try {
      await api.rejectVerification(detail.verificationId, text, token, docsToReplace);
      setRejecting(false);
      notifyReviewChanged();
      notifyMerchantChanged();
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('actionFailed'));
    } finally {
      setActing(false);
    }
  }

  const submitted = bothDates(detail?.submittedAt, locale);
  const sla = slaFor(detail?.submittedAt, pending, APPLICATION_SLA_HOURS);

  return (
    <AdminLayout
      crumbs={[{ label: tq('title'), href: `/${locale}/admin/verifications` }, { label: detail?.refId ?? '…' }]}
      actions={
        <>
          <button type="button" className="ad-btn" disabled={!prevId} onClick={() => go(prevId)}>
            <Icon name="chevron_left" />
            {t('previous')}
          </button>
          <button type="button" className="ad-btn" disabled={!nextId} onClick={() => go(nextId)}>
            {t('next')}
            <Icon name="chevron_right" />
          </button>
        </>
      }
    >
      {error ? (
        <div className="ad-card">
          <div className="ad-empty" style={{ minHeight: 300 }}>
            <span className="ad-empty__icon is-quiet">
              <Icon name="error" />
            </span>
            <h3>{t('loadFailed')}</h3>
            <p>{error}</p>
            <div className="ad-empty__actions">
              <button type="button" className="ad-btn ad-btn--lg" onClick={() => void load()}>
                {t('retry')}
              </button>
            </div>
          </div>
        </div>
      ) : !detail ? (
        <div className="ad-card">
          <Skeleton rows={10} />
        </div>
      ) : (
        <>
          {!pending && (
            <div className="ad-alert ad-alert--warn" role="status">
              <Icon name="lock" />
              <span>
                {t('decided', {
                  decision: tq(`status.${detail.status ?? 'pending'}`).toLowerCase(),
                  by: lastDecision?.by ?? t('anAdmin'),
                  when: stampLine(lastDecision?.at ?? detail.reviewedAt, locale),
                })}
              </span>
            </div>
          )}
          {actionError && (
            <div className="ad-alert" role="alert">
              <Icon name="error" />
              {actionError}
            </div>
          )}

          <section className="ad-card ad-review-head">
            <div>
              <div className="ad-review-head__meta">
                {detail.refId}
                <span className={`ad-pill ${pending ? 'ad-pill--review' : detail.status === 'approved' ? 'ad-pill--ok' : 'ad-pill--bad'}`}>
                  <Icon name={pending ? 'schedule' : detail.status === 'approved' ? 'verified_user' : 'error'} />
                  {tq(`status.${detail.status ?? 'pending'}`)}
                </span>
              </div>
              <h1>
                {detail.tradeName || detail.legalName}
                {detail.tradeName && detail.legalName && detail.tradeName !== detail.legalName && <small>({detail.legalName})</small>}
              </h1>
              <p>{t('submitted', { greg: submitted.greg, ec: submitted.ec, time: submitted.time ?? '' })}</p>
            </div>
            <div className={`ad-sla-box${sla.tone === 'late' ? ' is-late' : ''}`}>
              <Icon name="timer" />
              <div>
                <small>{t('slaTarget')}</small>
                <strong>{pending ? (sla.tone === 'late' ? t('slaLate', { hours: sla.hours }) : t('slaTargetValue')) : t('slaDone')}</strong>
              </div>
            </div>
          </section>

          <div className="ad-review">
            <div>
              <section className="ad-card ad-card__pad">
                <div className="ad-card__head">
                  <h2>{t('details.title')}</h2>
                  <small>{t('details.registry')}</small>
                </div>
                <div className="ad-kv">
                  <div>
                    <span>{t('details.legalName')}</span>
                    <strong>{app?.legalName || detail.legalName || '—'}</strong>
                  </div>
                  <div>
                    <span>{t('details.tradeName')}</span>
                    <strong>{app?.tradeName || detail.tradeName || '—'}</strong>
                  </div>
                  <div>
                    <span>{t('details.type')}</span>
                    <span className="ad-tag">
                      <Icon name={app?.category === 'restaurant' ? 'restaurant' : 'bed'} />
                      {tq(`kind.${app?.category === 'restaurant' ? 'dining' : 'stay'}`)}
                    </span>
                  </div>
                  <div>
                    <span>{t('details.phone')}</span>
                    <strong>{app?.phone || detail.phone || '—'}</strong>
                  </div>
                  <div>
                    <span>{t('details.applicant')}</span>
                    <strong>{detail.fullName || '—'}</strong>
                  </div>
                  <div>
                    <span>{t('details.email')}</span>
                    <strong>{detail.email ? <a href={`mailto:${detail.email}`}>{detail.email}</a> : '—'}</strong>
                  </div>
                  <div className="is-wide">
                    <span>{t('details.address')}</span>
                    <strong>{[app?.address, app?.subcity || detail.subcity, 'Addis Ababa'].filter(Boolean).join(', ')}</strong>
                  </div>
                  {app?.description && (
                    <div className="is-wide">
                      <span>{t('details.description')}</span>
                      <strong style={{ fontWeight: 400, lineHeight: 1.5 }}>{app.description}</strong>
                    </div>
                  )}
                </div>
                <div className="ad-payout">
                  <div>
                    <span>{t(payout?.method === 'telebirr' ? 'details.payoutTelebirr' : 'details.payout')}</span>
                    {payout ? (
                      <strong>
                        {payout.bankName} · {showAccount ? payout.accountNumber : mask(payout.accountNumber)}
                        <button type="button" onClick={() => setShowAccount((v) => !v)}>
                          {showAccount ? t('details.hide') : t('details.show')}
                        </button>
                      </strong>
                    ) : (
                      <strong>{t('details.noPayout')}</strong>
                    )}
                    {payout && <span style={{ marginTop: 4 }}>{t('details.accountName', { name: payout.accountName })}</span>}
                  </div>
                  {payout &&
                    (payoutMatch ? (
                      <span className="ad-pill ad-pill--ok">
                        <Icon name="check_circle" />
                        {t('details.match')}
                      </span>
                    ) : (
                      <span className="ad-pill ad-pill--draft">
                        <Icon name="warning" />
                        {t('details.noMatch')}
                      </span>
                    ))}
                </div>
              </section>

              <section className="ad-card ad-card__pad">
                <div className="ad-card__head">
                  <div>
                    <h2>{t('docs.title')}</h2>
                    <p>{t('docs.subtitle')}</p>
                  </div>
                  <small>{t('docs.count', { count: uploaded, total: REQUIRED_DOCS.length })}</small>
                </div>
                {docs.map(({ type, doc }, i) => {
                  const m = marks[type];
                  const expanded = pending && doc && !m && i === docs.findIndex((d) => d.doc && !marks[d.type]);
                  return (
                    <div key={type} className={`ad-doc${m === 'flag' ? ' is-flag' : ''}${!doc ? ' is-missing' : ''}`}>
                      <div className="ad-doc__row">
                        <span className="ad-doc__icon">
                          <Icon name={doc ? DOC_ICONS[type] : 'error'} />
                        </span>
                        <div className="ad-doc__name">
                          <strong>{td(type)}</strong>
                          <small>{doc ? [doc.fileName, formatSize(doc.size)].filter(Boolean).join(' · ') : t('docs.missing')}</small>
                        </div>
                        {!expanded && doc && (
                          <div className="ad-doc__actions">
                            <button type="button" className="ad-btn" onClick={() => setPreview(i)}>
                              <Icon name="visibility" />
                              {t('docs.preview')}
                            </button>
                            {m === 'ok' && (
                              <button type="button" className="ad-pill ad-pill--ok" style={{ border: 0, cursor: pending ? 'pointer' : 'default' }} onClick={() => pending && mark(type, 'ok')} title={pending ? t('docs.undo') : undefined}>
                                <Icon name="check_circle" />
                                {t('docs.verified')}
                              </button>
                            )}
                            {m === 'flag' && (
                              <button type="button" className="ad-pill ad-pill--bad" style={{ border: 0, cursor: 'pointer' }} onClick={() => mark(type, 'flag')} title={t('docs.undo')}>
                                <Icon name="flag" />
                                {t('docs.flagged')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {expanded && (
                        <div className="ad-doc__actions ad-doc__actions--below">
                          <button type="button" className="ad-btn" onClick={() => setPreview(i)}>
                            <Icon name="visibility" />
                            {t('docs.preview')}
                          </button>
                          <button type="button" className="ad-btn ad-btn--ok" onClick={() => mark(type, 'ok')}>
                            <Icon name="check_circle" />
                            {t('docs.approve')}
                          </button>
                          <button type="button" className="ad-btn ad-btn--redline" onClick={() => mark(type, 'flag')}>
                            <Icon name="flag" />
                            {t('docs.flag')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </div>

            <aside>
              {pending && (
                <section className="ad-card ad-card__pad">
                  <h2 style={{ marginBottom: 18 }}>{t('actions.title')}</h2>
                  <span className="ad-label">{t('actions.checklist')}</span>
                  {CHECKS.map((c) => (
                    <label key={c} className="ad-check">
                      <input type="checkbox" checked={!!checks[c]} onChange={(e) => setChecks((v) => ({ ...v, [c]: e.target.checked }))} />
                      {t(`actions.checks.${c}`, { count: REQUIRED_DOCS.length })}
                    </label>
                  ))}
                  <label className="ad-label" htmlFor="ad-reason">
                    {t('actions.reason')}
                  </label>
                  <select id="ad-reason" className="ad-select ad-select--block" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">{t('actions.reasonPlaceholder')}</option>
                    {reasons.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <label className="ad-label" htmlFor="ad-notes">
                    {t('actions.notes')}
                  </label>
                  <textarea id="ad-notes" className="ad-textarea" placeholder={t('actions.notesPlaceholder')} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={900} />
                  <div className="ad-side-actions">
                    <button type="button" className="ad-btn ad-btn--lg ad-btn--primary ad-btn--block" disabled={!canApprove} onClick={() => void approve()}>
                      <Icon name="verified" />
                      {acting ? t('actions.saving') : t('actions.approve')}
                    </button>
                    <button type="button" className="ad-btn ad-btn--lg ad-btn--redline ad-btn--block" disabled={acting} onClick={() => setRejecting(true)}>
                      <Icon name="assignment_return" />
                      {t('actions.return')}
                    </button>
                    {!canApprove && !acting && (
                      <small style={{ fontSize: 12, color: 'var(--g-muted)', lineHeight: 1.4 }}>
                        {uploaded < REQUIRED_DOCS.length
                          ? t('actions.hintMissing')
                          : flagged.length
                            ? t('actions.hintFlagged')
                            : t('actions.hintChecks')}
                      </small>
                    )}
                  </div>
                </section>
              )}
              <section className="ad-card ad-card__pad">
                <h2 style={{ marginBottom: 18 }}>{t('history')}</h2>
                <HistoryList events={detail.history ?? []} locale={locale} />
              </section>
            </aside>
          </div>

          {preview !== null && (
            <DocPreviewModal
              docs={docs}
              index={preview}
              marks={marks}
              onIndex={setPreview}
              readOnly={!pending}
              onMark={(type, value) => {
                setMarks((m) => ({ ...m, [type]: value }));
                const next = docs.findIndex((d, i) => i > preview && d.doc && !marks[d.type]);
                if (next >= 0) setPreview(next);
              }}
              onClose={() => setPreview(null)}
            />
          )}
          {rejecting && (
            <RejectModal
              title={t('rejectTitle', { ref: detail.refId ?? '' })}
              reasons={reasons}
              initialReason={reason || undefined}
              initialNote={notes}
              docs={REQUIRED_DOCS}
              initialFlagged={flagged}
              confirmLabel={t('confirmReject')}
              busy={acting}
              error={actionError}
              onConfirm={(text, docsToReplace) => void reject(text, docsToReplace)}
              onClose={() => setRejecting(false)}
            />
          )}
        </>
      )}
    </AdminLayout>
  );
}
