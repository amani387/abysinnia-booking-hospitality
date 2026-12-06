'use client';

import type { MeResponse } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useState } from 'react';
import { mmss, useCountdown } from '@/components/auth/authUi';
import '@/components/auth/auth.css';
import { GuestChrome } from '@/components/GuestChrome';
import { Icon } from '@/components/guest/ui';
import { api, getToken } from '@/lib/api-client';
import { stampBoth } from '@/lib/guestFormat';
import { type HeldSpot, readHold } from '@/lib/heldSpot';

type Card = { kind: 'notStarted' } | { kind: 'pending'; me: MeResponse } | { kind: 'returned'; me: MeResponse } | { kind: 'hold'; hold: HeldSpot };

/**
 * After any sign-in: admins and approved merchants go straight on; everyone else sees the one card that
 * says what to do next (finish the application, wait for review, fix it, or finish a held booking).
 */
function Continue() {
  const t = useTranslations('auth.route');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const [card, setCard] = useState<Card | null>(null);

  useEffect(() => {
    const token = getToken();
    const next = params.get('next');
    const safeNext = next && next.startsWith(`/${locale}/`) && !next.startsWith('//') ? next : null;
    if (!token) {
      router.replace(`/${locale}/login`);
      return;
    }
    api
      .getMe(token)
      .then((me) => {
        if (me.role === 'admin') return router.replace(safeNext?.startsWith(`/${locale}/admin`) ? safeNext : `/${locale}/admin`);
        const status = me.merchantVerification?.status ?? 'none';
        const asMerchant = me.role === 'merchant' || params.get('as') === 'merchant' || !!safeNext?.startsWith(`/${locale}/merchant`);
        if (asMerchant) {
          if (status === 'approved') return router.replace(safeNext ?? `/${locale}/merchant`);
          if (status === 'pending') return setCard({ kind: 'pending', me });
          if (status === 'rejected') return setCard({ kind: 'returned', me });
          return setCard({ kind: 'notStarted' });
        }
        const hold = readHold();
        if (hold) return setCard({ kind: 'hold', hold });
        router.replace(safeNext ?? `/${locale}`);
      })
      .catch(() => router.replace(`/${locale}/login?reason=expired`));
  }, [locale, params, router]);

  const holdLeft = useCountdown(card?.kind === 'hold' ? Date.parse(card.hold.expiresAt) : null);
  useEffect(() => {
    if (card?.kind === 'hold' && holdLeft === 0) router.replace(card.hold.href);
  }, [card, holdLeft, router]);

  return (
    <GuestChrome>
      <div className="au-route" aria-busy={!card}>
        {card && (
          <>
            <p className="au-route__eyebrow">{t('eyebrow')}</p>
            <h1>{t(`${card.kind}.heading`)}</h1>
            <p className="au-route__lead">{t(`${card.kind}.lead`)}</p>
          </>
        )}
        {!card && <div className="g-skel" style={{ height: 220, maxWidth: 600, marginTop: 80 }} />}

        {card?.kind === 'notStarted' && (
          <section className="au-rcard">
            <div className="au-rcard__top">
              <span className="au-rcard__chip">
                <Icon name="storefront" />
                {t('notStarted.chip')}
              </span>
            </div>
            <h2>{t('notStarted.title')}</h2>
            <p>{t('notStarted.body')}</p>
            <div className="au-rcard__actions">
              <Link href={`/${locale}/merchant/apply`} className="g-btn">
                {t('notStarted.action')}
                <Icon name="arrow_forward" />
              </Link>
              <Link href={`/${locale}`} className="g-btn g-btn--ghost">
                {t('browse')}
              </Link>
            </div>
          </section>
        )}

        {card?.kind === 'pending' && (
          <section className="au-rcard">
            <div className="au-rcard__top">
              <span className="au-rcard__chip au-rcard__chip--warn">
                <Icon name="schedule" />
                {t('pending.chip')}
              </span>
              <span className="au-rcard__who">{t('merchant')}</span>
            </div>
            <h2>{t('pending.title')}</h2>
            <p>
              {t('pending.body', {
                date: card.me.merchantVerification?.submittedAt ? stampBoth(card.me.merchantVerification.submittedAt, locale).split(' · ')[0]! : '—',
              })}
            </p>
            <div className="au-rcard__actions">
              <Link href={`/${locale}/merchant/pending`} className="g-btn g-btn--ghost">
                {t('pending.action')}
              </Link>
            </div>
          </section>
        )}

        {card?.kind === 'returned' && (
          <section className="au-rcard">
            <div className="au-rcard__top">
              <span className="au-rcard__chip au-rcard__chip--bad">
                <Icon name="error" />
                {t('returned.chip')}
              </span>
              <span className="au-rcard__who">{t('merchant')}</span>
            </div>
            <div className="au-rcard__note">
              <Icon name="warning" />
              <span>
                <small>{t('returned.feedback')}</small>
                <span>{card.me.merchantVerification?.reviewNote || t('returned.noNote')}</span>
              </span>
            </div>
            <div className="au-rcard__actions">
              <Link href={`/${locale}/merchant/apply`} className="g-btn">
                {t('returned.action')}
                <Icon name="upload_file" />
              </Link>
            </div>
          </section>
        )}

        {card?.kind === 'hold' && (
          <section className="au-rcard">
            <div className="au-rcard__top">
              <span className="au-rcard__chip au-rcard__chip--warn">
                <Icon name="timer" />
                {t('hold.chip', { time: mmss(holdLeft) })}
              </span>
              <span className="au-rcard__who">{t('hold.who')}</span>
            </div>
            <h2>
              {t('hold.title', { room: card.hold.room })} · <em>{t('hold.left', { time: mmss(holdLeft) })}</em>
            </h2>
            <p>{t('hold.body', { venue: card.hold.venue })}</p>
            <div className="au-rcard__actions">
              <Link href={`${card.hold.href}${card.hold.href.includes('?') ? '&' : '?'}hold=${card.hold.lockId}`} className="g-btn">
                {t('hold.action')}
                <Icon name="arrow_forward" />
              </Link>
              <Link href={`/${locale}`} className="g-btn g-btn--ghost">
                {t('hold.later')}
              </Link>
            </div>
          </section>
        )}
      </div>
    </GuestChrome>
  );
}

export default function ContinuePage() {
  return (
    <Suspense>
      <Continue />
    </Suspense>
  );
}
