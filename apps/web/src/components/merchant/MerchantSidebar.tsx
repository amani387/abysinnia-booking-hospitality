'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth';
import { useMerchantSession } from '@/hooks/useMerchantSession';

const NAV_ITEMS = [
  { key: 'dashboard', href: '', icon: '▦' },
  { key: 'properties', href: '/properties', icon: '▣' },
  { key: 'floorPlans', href: '/properties/demo/floor-plan', icon: '⬚' },
  { key: 'bookings', href: '/bookings', icon: '☰' },
  { key: 'analytics', href: '/analytics', icon: '◔' },
  { key: 'payouts', href: '/payouts', icon: '◈' },
  { key: 'settings', href: '/settings', icon: '⚙' },
] as const;

interface MerchantSidebarProps {
  locked?: boolean;
}

export function MerchantSidebar({ locked = false }: MerchantSidebarProps) {
  const t = useTranslations('merchant.nav');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const { logout } = useAuth();
  const { businessName, status } = useMerchantSession();
  const base = `/${locale}/merchant`;

  function isActive(href: string) {
    const full = href ? `${base}${href}` : base;
    if (href === '') return pathname === base || pathname === `${base}/`;
    if (href === '/properties') {
      return pathname.startsWith(`${base}/properties`) && !pathname.includes('floor-plan');
    }
    if (href.includes('floor-plan')) {
      return pathname.includes('/floor-plan');
    }
    return pathname.startsWith(full);
  }

  return (
    <aside className="merchant-sidebar">
      <div className="merchant-sidebar__brand">
        <Link href={`/${locale}`} className="merchant-sidebar__logo">
          AbyssiniaBooking
        </Link>
        <span className="merchant-sidebar__subtitle">{t('portal')}</span>
      </div>

      <nav className="merchant-sidebar__nav" aria-label="Merchant">
        {NAV_ITEMS.map(({ key, href, icon }) => {
          const fullHref = href ? `${base}${href}` : base;
          const active = isActive(href);
          const isLocked = locked || (key !== 'dashboard' && status !== 'approved');

          if (isLocked) {
            return (
              <span key={key} className="merchant-sidebar__link merchant-sidebar__link--locked" aria-disabled>
                <span className="merchant-sidebar__icon" aria-hidden>
                  {icon}
                </span>
                {t(key)}
                <span className="merchant-sidebar__lock" aria-hidden>
                  🔒
                </span>
              </span>
            );
          }

          return (
            <Link
              key={key}
              href={fullHref}
              className={`merchant-sidebar__link${active ? ' merchant-sidebar__link--active' : ''}`}
            >
              <span className="merchant-sidebar__icon" aria-hidden>
                {icon}
              </span>
              {t(key)}
            </Link>
          );
        })}
      </nav>

      <div className="merchant-sidebar__footer">
        <div className="merchant-sidebar__profile">
          <span className="merchant-sidebar__avatar" aria-hidden>
            {businessName.charAt(0)}
          </span>
          <div>
            <p className="merchant-sidebar__profile-name">{businessName}</p>
            {status === 'approved' && <span className="badge badge--live">{t('verified')}</span>}
          </div>
        </div>
        <Link href={`/${locale}/merchant/help`} className="merchant-sidebar__footer-link">
          {t('help')}
        </Link>
        <button type="button" className="merchant-sidebar__footer-link" onClick={logout}>
          {t('logout')}
        </button>
      </div>
    </aside>
  );
}
