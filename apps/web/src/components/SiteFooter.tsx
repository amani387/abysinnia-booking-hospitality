'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

export function SiteFooter() {
  const t = useTranslations('footer');
  const { locale } = useParams<{ locale: string }>();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="site-footer__brand">
            <Link href={`/${locale}`} className="site-logo">
              <span className="site-logo__mark" aria-hidden>
                A
              </span>
              <span>{t('brand')}</span>
            </Link>
            <p>{t('tagline')}</p>
          </div>

          <div className="site-footer__col">
            <h4>{t('platform')}</h4>
            <Link href={`/${locale}`}>{t('hotels')}</Link>
            <Link href={`/${locale}`}>{t('restaurants')}</Link>
            <Link href={`/${locale}/merchant`}>{t('merchantPortal')}</Link>
          </div>

          <div className="site-footer__col">
            <h4>{t('support')}</h4>
            <Link href="#">{t('contact')}</Link>
            <Link href="#">{t('terms')}</Link>
            <Link href="#">{t('privacy')}</Link>
          </div>

          <div className="site-footer__col">
            <h4>{t('contactTitle')}</h4>
            <p style={{ fontSize: '0.88rem', color: 'var(--outline)', lineHeight: 1.6 }}>
              {t('address')}
            </p>
            <a href="mailto:support@abyssiniabooking.com" style={{ fontSize: '0.88rem', color: 'var(--primary-container)' }}>
              support@abyssiniabooking.com
            </a>
          </div>
        </div>

        <p className="site-footer__copy">© {new Date().getFullYear()} {t('brand')}. {t('rights')}</p>
      </div>
    </footer>
  );
}
