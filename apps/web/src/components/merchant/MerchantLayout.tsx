'use client';

import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ErpShell } from '@/components/erp/ErpShell';
import { useMerchantSession } from '@/hooks/useMerchantSession';

interface MerchantLayoutProps {
  children: React.ReactNode;
  title?: string;
  breadcrumb?: string;
  /** Everything but the dashboard is locked until the merchant is approved. */
  locked?: boolean;
  footer?: React.ReactNode;
}

const NAV = [
  { key: 'dashboard', href: '', icon: 'space_dashboard' },
  { key: 'properties', href: '/properties', icon: 'apartment' },
  { key: 'bookings', href: '/bookings', icon: 'event_note' },
  { key: 'payouts', href: '/payouts', icon: 'payments' },
  { key: 'analytics', href: '/analytics', icon: 'monitoring' },
  { key: 'settings', href: '/settings', icon: 'settings' },
] as const;

export function MerchantLayout({ children, title, breadcrumb, locked, footer }: MerchantLayoutProps) {
  const t = useTranslations('merchant.nav');
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const { status, businessName, refId } = useMerchantSession();
  const tg = useTranslations('guest.venue');
  const base = `/${locale}/merchant`;
  const approved = status === 'approved' && !locked;

  const items = NAV.map(({ key, href, icon }) => ({
    key,
    icon,
    label: t(key),
    href: `${base}${href}`,
    locked: key !== 'dashboard' && !approved,
    active: href ? pathname.startsWith(`${base}${href}`) : pathname === base || pathname === `${base}/`,
  }));

  return (
    <ErpShell
      theme="warm"
      product={t('portal')}
      crumbs={[t('portal'), breadcrumb ?? title ?? t('dashboard')]}
      groups={[{ items }]}
      sideFooter={
        status === 'approved' && businessName ? (
          <div className="erp-host">
            <span className="erp-host__badge">
              <span className="msi" aria-hidden>
                verified_user
              </span>
              {tg('verified')}
            </span>
            <strong>{businessName}</strong>
            {refId && <span>ID: {refId}</span>}
          </div>
        ) : null
      }
    >
      <main className="erp-page">
        {title && (
          <div className="erp-head">
            <h1>{title}</h1>
          </div>
        )}
        {children}
      </main>
      {footer && <footer className="merchant-footer">{footer}</footer>}
    </ErpShell>
  );
}

/** Onboarding frame (application, review status): no sidebar until the merchant is approved. */
export function MerchantOnboardingLayout({ children, crumb }: { children: React.ReactNode; crumb?: string }) {
  const t = useTranslations('merchant.nav');
  return (
    <ErpShell theme="warm" product={t('portal')} crumbs={[t('portal'), crumb ?? t('onboarding')]}>
      <main className="erp-page erp-page--narrow">{children}</main>
    </ErpShell>
  );
}
