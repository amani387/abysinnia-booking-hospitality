'use client';

import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth';

export function SiteHeader() {
  const t = useTranslations('common');
  const tn = useTranslations('nav');
  const tb = useTranslations('bookings');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const { isLoggedIn, email, ready, logout } = useAuth();

  function handleLogout() {
    logout();
    router.push(`/${locale}`);
  }

  const displayName = email?.split('@')[0] ?? 'Guest';

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link href={`/${locale}`} className="site-logo">
          <span className="site-logo__mark" aria-hidden>
            A
          </span>
          <span>{t('appName')}</span>
        </Link>

        <nav className="site-nav" aria-label="Main">
          <div className="site-nav__links">
            <Link href={`/${locale}`} className={pathname === `/${locale}` ? 'is-active' : ''}>
              {tn('hotels')}
            </Link>
            <Link href={`/${locale}?category=dine`}>{tn('restaurants')}</Link>
            {ready && isLoggedIn ? (
              <Link href={`/${locale}/bookings`} className={pathname.includes('/bookings') ? 'is-active' : ''}>
                {tb('title')}
              </Link>
            ) : (
              <Link href={`/${locale}/merchant`}>{tn('merchantPortal')}</Link>
            )}
          </div>

          <div className="site-nav__actions">
            <div className="lang-switch" role="group" aria-label="Language">
              <Link href={pathname.replace(`/${locale}`, '/en') || '/en'} className={locale === 'en' ? 'is-active' : ''}>
                EN
              </Link>
              <Link href={pathname.replace(`/${locale}`, '/am') || '/am'} className={locale === 'am' ? 'is-active' : ''}>
                አማ
              </Link>
            </div>

            {ready && isLoggedIn ? (
              <div className="user-menu">
                <span className="user-menu__email" title={email ?? undefined}>
                  {displayName}
                </span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={handleLogout}>
                  {t('logout')}
                </button>
              </div>
            ) : (
              <>
                <Link href={`/${locale}/login`} className="nav-link">
                  {t('login')}
                </Link>
                <Link href={`/${locale}/register`} className="btn btn--sm">
                  {t('register')}
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
