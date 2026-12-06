'use client';

import type { MerchantPropertySummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import { OnboardingFrame } from '@/components/merchant/OnboardingFrame';
import { useMerchantSession } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';

/** First screen after approval: welcome plus the four steps to a live listing, ticked off from real data. */
export default function MerchantWelcomePage() {
  const t = useTranslations('merchant.onboard.welcome');
  const { locale } = useParams<{ locale: string }>();
  const { me, businessName, refId } = useMerchantSession();
  const [properties, setProperties] = useState<MerchantPropertySummary[]>([]);

  useEffect(() => {
    const token = getToken();
    if (token) api.listMerchantProperties(token).then(setProperties).catch(() => setProperties([]));
  }, []);

  const first = properties[0];
  const base = `/${locale}/merchant`;
  const steps = [
    { key: 'property', done: properties.length > 0, href: `${base}/properties/new` },
    {
      key: 'floor',
      done: properties.some((p) => (p.roomCount ?? 0) > 0),
      href: first?.id ? `${base}/properties/${first.id}/floor-plan` : `${base}/properties/new`,
    },
    {
      key: 'prices',
      done: properties.some((p) => (p.priceFrom ?? 0) > 0),
      href: first?.id ? `${base}/properties/${first.id}/floor-plan` : `${base}/properties/new`,
    },
    {
      key: 'submit',
      done: properties.some((p) => p.listingStatus === 'pending' || p.listingStatus === 'live'),
      href: first?.id ? `${base}/properties/new?id=${first.id}` : `${base}/properties/new`,
    },
  ];
  const next = steps.find((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const firstName = (me?.fullName ?? '').split(' ')[0];

  return (
    <OnboardingFrame subtitle={t('portal')} width="mid">
      <section className="ob-welcome">
        <div className="ob-welcome__icon">
          <Icon name="check_circle" />
        </div>
        <span className="ob-badge-ok">
          <Icon name="verified_user" />
          {t('badge')}
        </span>
        <h1>{firstName ? t('title', { name: firstName }) : t('titleNoName')}</h1>
        <p>{t('body', { business: refId ? `${businessName || t('yourBusiness')} (${refId})` : businessName || t('yourBusiness') })}</p>

        <div className="ob-gs">
          <header>
            <h2>{t('started')}</h2>
            <small>{t('progress', { done: doneCount, total: steps.length })}</small>
          </header>
          <ol>
            {steps.map((step, i) => {
              const isNext = step === next;
              return (
                <li key={step.key} className={step.done ? 'is-done' : isNext ? 'is-on' : ''}>
                  <span>{step.done ? <Icon name="check" /> : i + 1}</span>
                  <div>
                    <strong>{t(`steps.${step.key}`)}</strong>
                    <small>{t(`stepsSub.${step.key}`)}</small>
                  </div>
                  {step.done ? (
                    <span className="g-pill g-pill--ok">{t('done')}</span>
                  ) : isNext ? (
                    <Link href={step.href} className="g-btn">
                      {t('start')}
                    </Link>
                  ) : (
                    <span className="g-pill g-pill--muted" style={{ fontWeight: 500, fontSize: 12 }}>
                      {t('upcoming')}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {next ? (
          <Link href={next.href} className="g-btn ob-welcome__cta">
            {t(`cta.${next.key}`)} →
          </Link>
        ) : (
          <Link href={base} className="g-btn ob-welcome__cta">
            {t('cta.dashboard')} →
          </Link>
        )}
      </section>
    </OnboardingFrame>
  );
}
