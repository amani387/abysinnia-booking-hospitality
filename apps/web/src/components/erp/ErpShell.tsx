'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMerchantSession } from '@/hooks/useMerchantSession';
import { useAuth } from '@/lib/auth';
import './erp.css';

export type ErpNavItem = {
  key: string;
  label: string;
  icon: string;
  href?: string;
  count?: number;
  /** Count shown in grey (informational) instead of blue (needs action). */
  quietCount?: boolean;
  locked?: boolean;
  active?: boolean;
};

export type ErpNavGroup = { label?: string; items: ErpNavItem[] };

type ErpShellProps = {
  product: string;
  groups?: ErpNavGroup[];
  crumbs: string[];
  children: React.ReactNode;
  /** Warm terracotta theme used by the merchant portal; the admin console stays navy. */
  theme?: 'warm';
  /** Shown above the sign-out links in the sidebar. */
  sideFooter?: React.ReactNode;
};

function initials(name?: string, email?: string) {
  const source = name?.trim() || email || '?';
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?').concat(parts[1]?.[0] ?? '').toUpperCase();
}

/**
 * Back-office frame shared by the admin console and the merchant portal: navy sidebar with
 * counters, breadcrumb bar with the signed-in user. Without `groups` it renders the bare
 * onboarding frame (no sidebar) used while a merchant applies.
 */
export function ErpShell({ product, groups, crumbs, children, theme, sideFooter }: ErpShellProps) {
  const t = useTranslations('erp');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const { logout } = useAuth();
  const { me } = useMerchantSession();

  return (
    <div className={`erp${groups ? '' : ' erp--bare'}${theme === 'warm' ? ' erp--warm' : ''}`}>
      {groups && (
        <aside className="erp-side">
          <Link href={`/${locale}`} className="erp-brand">
            <span className="erp-brand__mark">AB</span>
            <span>
              <strong>Abyssinia Booking</strong>
              <small>{product}</small>
            </span>
          </Link>
          <nav className="erp-nav" aria-label={product}>
            {groups.map((group, i) => (
              <div key={group.label ?? i} style={{ display: 'contents' }}>
                {group.label && <p className="erp-nav__label">{group.label}</p>}
                {group.items.map((item) => {
                  const body = (
                    <>
                      <span className={`erp-nav__icon${/^[a-z_]+$/.test(item.icon) ? ' msi' : ''}`} aria-hidden>
                        {item.icon}
                      </span>
                      {item.label}
                      {item.locked ? (
                        <span className="erp-nav__count erp-nav__count--quiet" aria-label={t('locked')}>
                          🔒
                        </span>
                      ) : (
                        !!item.count && (
                          <span className={`erp-nav__count${item.quietCount ? ' erp-nav__count--quiet' : ''}`}>{item.count}</span>
                        )
                      )}
                    </>
                  );
                  return item.locked || !item.href ? (
                    <span key={item.key} className="erp-nav__item is-locked" aria-disabled title={t('lockedHint')}>
                      {body}
                    </span>
                  ) : (
                    <Link key={item.key} href={item.href} className={`erp-nav__item${item.active ? ' is-active' : ''}`}>
                      {body}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="erp-side__foot">
            {sideFooter}
            <Link href={`/${locale}`}>{t('guestSite')}</Link>
            <button type="button" onClick={logout}>
              {t('signOut')}
            </button>
          </div>
        </aside>
      )}

      <div className="erp-main">
        <header className="erp-top">
          {!groups && (
            <Link href={`/${locale}`} className="erp-brand" style={{ border: 0, padding: 0 }}>
              <span className="erp-brand__mark">AB</span>
              <span>
                <strong style={{ color: 'var(--erp-text)' }}>Abyssinia Booking</strong>
                <small>{product}</small>
              </span>
            </Link>
          )}
          <nav className="erp-crumbs" aria-label={t('breadcrumb')}>
            {crumbs.map((crumb, i) => (
              <span key={`${crumb}-${i}`} style={{ display: 'contents' }}>
                {i > 0 && <i aria-hidden>/</i>}
                <span>{crumb}</span>
              </span>
            ))}
          </nav>
          <div className="erp-top__right">
            <div className="erp-lang" role="group" aria-label={t('language')}>
              <Link href={pathname.replace(`/${locale}`, '/en')} className={locale === 'en' ? 'is-on' : ''}>
                EN
              </Link>
              <Link href={pathname.replace(`/${locale}`, '/am')} className={locale === 'am' ? 'is-on' : ''}>
                አማ
              </Link>
            </div>
            {me && (
              <div className="erp-user">
                <span className="erp-user__avatar" aria-hidden>
                  {initials(me.fullName, me.email)}
                </span>
                <div>
                  <strong>{me.fullName || me.email}</strong>
                  <small>
                    {me.email} · {t(`roles.${me.role ?? 'guest'}`)}
                  </small>
                </div>
              </div>
            )}
            {!groups && me && (
              <button type="button" className="erp-btn erp-btn--sm" onClick={logout}>
                {t('signOut')}
              </button>
            )}
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
