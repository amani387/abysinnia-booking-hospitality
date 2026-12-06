'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { GuestChrome } from '@/components/GuestChrome';
import { Icon } from '@/components/guest/ui';
import { SystemState } from '@/components/system/SystemState';
import { useMerchantSession } from '@/hooks/useMerchantSession';
import { useAuth } from '@/lib/auth';
import '@/components/guest/guest.css';

/**
 * Admin pages render only for an admin account. Signed out → admin sign-in. A session that can no
 * longer be checked → "session expired". Signed in with another account (sign-ins are shared by every
 * tab in this browser) → "access restricted" with the way back to that account's own portal.
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const t = useTranslations('system');
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const { isLoggedIn, ready: authReady, logout } = useAuth();
  const { me, role, ready: sessionReady, error } = useMerchantSession();

  useEffect(() => {
    if (authReady && !isLoggedIn) router.replace(`/${locale}/login/admin`);
  }, [authReady, isLoggedIn, locale, router]);

  if (!authReady || !sessionReady || !isLoggedIn) {
    return <div className="g-app" style={{ minHeight: '100dvh' }} aria-busy />;
  }

  const signInAgain = () => {
    logout();
    router.push(`/${locale}/login/admin`);
  };

  if (error) {
    return (
      <GuestChrome>
        <div className="g-wrap sys-page">
          <SystemState
            kind="session"
            chip={t('session.chip')}
            tag={t('session.tag')}
            title={t('session.title')}
            body={t('session.bodyAdmin')}
            actions={
              <button type="button" className="g-btn g-btn--lg" onClick={signInAgain}>
                <Icon name="login" />
                {t('session.action')}
              </button>
            }
          />
        </div>
      </GuestChrome>
    );
  }

  if (role !== 'admin') {
    const merchant = role === 'merchant';
    return (
      <GuestChrome>
        <div className="g-wrap sys-page">
          <SystemState
            kind="forbidden"
            chip={t('forbidden.chip')}
            tag={t('forbidden.tag')}
            title={t('forbidden.title')}
            body={t(merchant ? 'forbidden.bodyMerchant' : 'forbidden.bodyGuest', { email: me?.email ?? '—' })}
            actions={
              <>
                {merchant ? (
                  <Link href={`/${locale}/merchant`} className="g-btn g-btn--lg">
                    <Icon name="storefront" />
                    {t('forbidden.merchantPortal')}
                  </Link>
                ) : (
                  <Link href={`/${locale}`} className="g-btn g-btn--lg">
                    <Icon name="home" />
                    {t('notFound.action')}
                  </Link>
                )}
                <button type="button" className="g-btn g-btn--ghost g-btn--lg" onClick={signInAgain}>
                  {t('forbidden.switch')}
                </button>
              </>
            }
          />
        </div>
      </GuestChrome>
    );
  }

  return <>{children}</>;
}
