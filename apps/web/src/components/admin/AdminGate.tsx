'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useMerchantSession } from '@/hooks/useMerchantSession';

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { locale } = useParams<{ locale: string }>();
  const router = useRouter();
  const { isLoggedIn, ready: authReady } = useAuth();
  const { role, ready: merchantReady } = useMerchantSession();

  useEffect(() => {
    if (!authReady || !merchantReady) return;
    if (!isLoggedIn) {
      router.replace(`/${locale}/login?portal=admin`);
      return;
    }
    if (role !== 'admin') {
      router.replace(`/${locale}/merchant`);
    }
  }, [authReady, merchantReady, isLoggedIn, role, locale, router]);

  if (!authReady || !merchantReady) {
    return <div className="skeleton" style={{ height: '100vh' }} />;
  }

  return <>{children}</>;
}
