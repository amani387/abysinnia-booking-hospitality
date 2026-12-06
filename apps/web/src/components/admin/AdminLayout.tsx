'use client';

import type { AdminSummary } from '@ethiopia-booking/api-types';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Fragment, useEffect, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import { useMerchantSession } from '@/hooks/useMerchantSession';
import { api, getToken } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import '@/components/erp/erp.css';
import '@/components/guest/guest.css';
import './admin.css';

const REVIEW_CHANGED = 'admin-review-changed';

/** Call after an approve/reject so the sidebar counters and overview refresh. */
export function notifyReviewChanged() {
  window.dispatchEvent(new Event(REVIEW_CHANGED));
}

export function useAdminSummary() {
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  useEffect(() => {
    const load = () => {
      const token = getToken();
      if (token) api.getAdminSummary(token).then(setSummary).catch(() => setSummary(null));
    };
    load();
    window.addEventListener(REVIEW_CHANGED, load);
    return () => window.removeEventListener(REVIEW_CHANGED, load);
  }, []);
  return summary;
}

export type Crumb = { label: string; href?: string };

type AdminLayoutProps = {
  children: React.ReactNode;
  /** Single trailing crumb (kept for older pages). */
  crumb?: string;
  crumbs?: Crumb[];
  /** Icon shown before the crumbs. */
  crumbIcon?: string;
  /** Right side of the top bar (e.g. Previous / Next). */
  actions?: React.ReactNode;
};

function initials(name?: string, email?: string) {
  const source = name?.trim() || email || '?';
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return (parts[0]?.[0] ?? '?').concat(parts[1]?.[0] ?? '').toUpperCase();
}

export function AdminLayout({ children, crumb, crumbs, crumbIcon, actions }: AdminLayoutProps) {
  const t = useTranslations('admin');
  const tf = useTranslations('guest.footer');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const summary = useAdminSummary();
  const { me } = useMerchantSession();
  const { logout } = useAuth();
  const base = `/${locale}/admin`;
  const switchTo = (next: string) => pathname.replace(new RegExp(`^/${locale}`), `/${next}`) || `/${next}`;

  const nav = [
    { key: 'overview', href: base, icon: 'dashboard', active: pathname === base },
    {
      key: 'verifications',
      href: `${base}/verifications`,
      icon: 'verified_user',
      count: summary?.verifications?.pending,
      active: pathname.startsWith(`${base}/verifications`),
    },
    {
      key: 'properties',
      href: `${base}/properties`,
      icon: 'map',
      count: summary?.properties?.pending,
      active: pathname.startsWith(`${base}/properties`),
    },
  ];

  const trail: Crumb[] = crumbs ?? [{ label: crumb ?? t('nav.overview') }];

  return (
    <div className="g-app ad-app">
      <aside className="ad-side">
        <Link href={base} className="ad-brand">
          <span className="ad-brand__mark">
            <Icon name="shield" />
          </span>
          <span>
            <strong>Abyssinia Booking</strong>
            <small>{t('shell.portal')}</small>
          </span>
        </Link>
        <nav className="ad-nav" aria-label={t('shell.navLabel')}>
          {nav.map((item) => (
            <Link key={item.key} href={item.href} className={item.active ? 'is-on' : ''} aria-current={item.active ? 'page' : undefined}>
              <Icon name={item.icon} />
              {t(`shell.nav.${item.key}`)}
              {item.count !== undefined && <b className={item.count ? '' : 'is-zero'}>{item.count}</b>}
            </Link>
          ))}
        </nav>
        <div className="ad-user">
          <span className="ad-user__avatar">{initials(me?.fullName, me?.email)}</span>
          <div>
            <strong>{me?.fullName || me?.email || '—'}</strong>
            <small>{t('shell.role')}</small>
          </div>
          <button
            type="button"
            title={t('logout')}
            aria-label={t('logout')}
            onClick={() => {
              logout();
              router.push(`/${locale}/login/admin`);
            }}
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <div className="ad-col">
        <header className="ad-top">
          <nav className="ad-crumbs" aria-label="Breadcrumb">
            {crumbIcon && <Icon name={crumbIcon} />}
            {trail.map((c, i) => (
              <Fragment key={`${c.label}-${i}`}>
                {i > 0 && <span aria-hidden>/</span>}
                {i === trail.length - 1 ? (
                  <strong aria-current="page">{c.label}</strong>
                ) : c.href ? (
                  <Link href={c.href}>{c.label}</Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </Fragment>
            ))}
          </nav>
          <div className="ad-top__right">
            <div className="ad-lang" role="group" aria-label="Language">
              <Link href={switchTo('en')} className={locale === 'en' ? 'is-on' : ''} lang="en">
                EN
              </Link>
              <span aria-hidden>/</span>
              <Link href={switchTo('am')} className={locale === 'am' ? 'is-on' : ''} lang="am">
                አማ
              </Link>
            </div>
            {actions && (
              <>
                <span className="ad-sep" aria-hidden />
                {actions}
              </>
            )}
          </div>
        </header>
        <main className="ad-main">{children}</main>
        <footer className="ad-foot">{tf('copy', { year: new Date().getFullYear() })}</footer>
      </div>
    </div>
  );
}
