'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

interface MerchantTopBarProps {
  title?: string;
  breadcrumb?: string;
}

export function MerchantTopBar({ title, breadcrumb }: MerchantTopBarProps) {
  const t = useTranslations('merchant');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();

  return (
    <header className="merchant-topbar">
      <div className="merchant-topbar__left">
        {breadcrumb ? (
          <p className="merchant-topbar__breadcrumb">{breadcrumb}</p>
        ) : (
          <p className="merchant-topbar__welcome">{t('welcomeBack')}</p>
        )}
        {title && <h1 className="merchant-topbar__title">{title}</h1>}
      </div>

      <div className="merchant-topbar__actions">
        <div className="lang-switch" role="group" aria-label="Language">
          <Link href={pathname.replace(`/${locale}`, '/en') || '/en'} className={locale === 'en' ? 'is-active' : ''}>
            EN
          </Link>
          <Link href={pathname.replace(`/${locale}`, '/am') || '/am'} className={locale === 'am' ? 'is-active' : ''}>
            አማ
          </Link>
        </div>
        <button type="button" className="merchant-topbar__icon-btn" aria-label="Notifications">
          🔔
        </button>
        <button type="button" className="merchant-topbar__icon-btn" aria-label="Help">
          ?
        </button>
        <span className="merchant-topbar__avatar" aria-hidden>
          ST
        </span>
      </div>
    </header>
  );
}
