'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth';

const ADMIN_NAV = [
  { key: 'verifications', href: '/verifications', icon: '✓' },
  { key: 'properties', href: '/properties', icon: '▣' },
] as const;

export function AdminLayout({ children, title }: { children: React.ReactNode; title?: string }) {
  const t = useTranslations('admin');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const { logout } = useAuth();
  const base = `/${locale}/admin`;

  return (
    <div className="merchant-app">
      <aside className="merchant-sidebar merchant-sidebar--admin">
        <div className="merchant-sidebar__brand">
          <Link href={`/${locale}`} className="merchant-sidebar__logo">
            AbyssiniaBooking
          </Link>
          <span className="merchant-sidebar__subtitle">{t('portal')}</span>
        </div>

        <nav className="merchant-sidebar__nav" aria-label="Admin">
          {ADMIN_NAV.map(({ key, href, icon }) => {
            const fullHref = `${base}${href}`;
            const active = pathname.startsWith(fullHref);
            return (
              <Link
                key={key}
                href={fullHref}
                className={`merchant-sidebar__link${active ? ' merchant-sidebar__link--active' : ''}`}
              >
                <span className="merchant-sidebar__icon" aria-hidden>
                  {icon}
                </span>
                {t(`nav.${key}`)}
              </Link>
            );
          })}
        </nav>

        <div className="merchant-sidebar__footer">
          <button type="button" className="merchant-sidebar__footer-link" onClick={logout}>
            {t('logout')}
          </button>
        </div>
      </aside>

      <div className="merchant-main">
        <header className="merchant-topbar">
          <div className="merchant-topbar__left">
            <p className="merchant-topbar__breadcrumb">{t('breadcrumb')}</p>
            {title && <h1 className="merchant-topbar__title">{title}</h1>}
          </div>
        </header>
        <div className="merchant-content">{children}</div>
      </div>
    </div>
  );
}
