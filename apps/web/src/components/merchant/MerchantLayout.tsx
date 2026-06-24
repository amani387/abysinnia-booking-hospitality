'use client';

import { MerchantSidebar } from '@/components/merchant/MerchantSidebar';
import { MerchantTopBar } from '@/components/merchant/MerchantTopBar';

interface MerchantLayoutProps {
  children: React.ReactNode;
  title?: string;
  breadcrumb?: string;
  locked?: boolean;
  footer?: React.ReactNode;
}

export function MerchantLayout({ children, title, breadcrumb, locked, footer }: MerchantLayoutProps) {
  return (
    <div className="merchant-app">
      <MerchantSidebar locked={locked} />
      <div className="merchant-main">
        <MerchantTopBar title={title} breadcrumb={breadcrumb} />
        <div className="merchant-content">{children}</div>
        {footer && <footer className="merchant-footer">{footer}</footer>}
      </div>
    </div>
  );
}

/** Onboarding wizard — logo header only, no sidebar */
export function MerchantOnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="merchant-onboarding">
      <header className="merchant-onboarding__header">
        <div className="merchant-onboarding__logo">
          <span className="site-logo__mark" aria-hidden>
            A
          </span>
          AbyssiniaBooking
        </div>
        <a href="mailto:merchants@abyssiniabooking.com" className="merchant-onboarding__support">
          Merchant Support
        </a>
      </header>
      <main className="merchant-onboarding__main">{children}</main>
    </div>
  );
}
