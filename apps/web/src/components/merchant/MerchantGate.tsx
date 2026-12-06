'use client';

import { useEffect } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useMerchantSession } from '@/hooks/useMerchantSession';

const PUBLIC_PATHS = ['/apply'];
const PENDING_ONLY = ['/pending'];

export function MerchantGate({ children }: { children: React.ReactNode }) {
  const { locale } = useParams<{ locale: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const { isLoggedIn, ready: authReady } = useAuth();
  const { status, ready: merchantReady } = useMerchantSession();

  const suffix = pathname.replace(`/${locale}/merchant`, '') || '/';
  const isPublic = PUBLIC_PATHS.some((p) => suffix.startsWith(p));
  const isPendingPage = PENDING_ONLY.some((p) => suffix.startsWith(p));

  useEffect(() => {
    if (!authReady || !merchantReady) return;

    // The application needs an account too (uploads and the submission are tied to it).
    if (!isLoggedIn) {
      router.replace(`/${locale}/login?portal=merchant`);
      return;
    }

    // A rejected merchant goes back to the application (with the reason), even from the status page.
    if ((status === 'none' || status === 'rejected') && !isPublic) {
      router.replace(`/${locale}/merchant/apply`);
      return;
    }

    if (status === 'pending' && !isPublic && !isPendingPage) {
      router.replace(`/${locale}/merchant/pending`);
      return;
    }

    // Approval lands on the welcome page (from the status page, or a stale link to the application).
    if (status === 'approved' && (isPendingPage || isPublic)) {
      router.replace(`/${locale}/merchant/welcome`);
    }
  }, [authReady, merchantReady, isLoggedIn, status, isPublic, isPendingPage, locale, router]);

  if (!authReady || !merchantReady) {
    return (
      <div className="merchant-app merchant-app--loading">
        <div className="skeleton" style={{ width: 240, height: '100vh' }} />
        <div className="skeleton" style={{ flex: 1, height: '100vh' }} />
      </div>
    );
  }

  return <>{children}</>;
}
