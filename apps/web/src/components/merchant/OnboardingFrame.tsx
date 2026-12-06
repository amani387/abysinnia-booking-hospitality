'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Icon } from '@/components/guest/ui';
import '@/components/guest/guest.css';
import './onboarding.css';

type OnboardingFrameProps = {
  children: React.ReactNode;
  /** Shown under the brand: "Merchant Onboarding" or "Merchant Portal". */
  subtitle?: string;
  /** Right side of the top bar, next to the language switch. */
  action?: React.ReactNode;
  /** Optional element before the language switch (e.g. the auto-refresh pill). */
  status?: React.ReactNode;
  width?: 'narrow' | 'mid' | 'wide';
  footAlign?: 'center' | 'left';
};

/** Chrome for the merchant application and its status pages: brand, language, one action, no sidebar. */
export function OnboardingFrame({ children, subtitle, action, status, width = 'narrow', footAlign = 'center' }: OnboardingFrameProps) {
  const t = useTranslations('merchant.onboard');
  const tf = useTranslations('guest.footer');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const switchTo = (next: string) => pathname.replace(new RegExp(`^/${locale}`), `/${next}`) || `/${next}`;

  return (
    <div className="g-app">
      <header className="ob-top">
        <div className="ob-top__inner">
          <Link href={`/${locale}`} className="ob-brand">
            <span className="ob-brand__mark">
              <Icon name="storefront" />
            </span>
            <span className="ob-brand__text">
              <strong>Abyssinia Booking</strong>
              <small>{subtitle ?? t('frame')}</small>
            </span>
          </Link>
          <div className="ob-top__right">
            {status}
            <div className="ob-lang" role="group" aria-label="Language">
              <Icon name="language" />
              <Link href={switchTo('en')} className={locale === 'en' ? 'is-on' : ''} lang="en">
                EN
              </Link>
              <span aria-hidden>/</span>
              <Link href={switchTo('am')} className={locale === 'am' ? 'is-on' : ''} lang="am">
                አማ
              </Link>
            </div>
            {action}
          </div>
        </div>
      </header>
      <main className={`ob-main${width === 'wide' ? ' ob-main--wide' : width === 'mid' ? ' ob-main--mid' : ''}`}>{children}</main>
      <footer className={`ob-foot${footAlign === 'left' ? ' ob-foot--left' : ''}`}>
        {tf('copy', { year: new Date().getFullYear() })}
      </footer>
    </div>
  );
}
