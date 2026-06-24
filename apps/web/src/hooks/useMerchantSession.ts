'use client';

import { useCallback, useEffect, useState } from 'react';
import type { MeResponse, MerchantVerificationResponse } from '@ethiopia-booking/api-types';
import { api, getToken } from '@/lib/api-client';

export type UserRole = MeResponse['role'];
export type MerchantStatus = MerchantVerificationResponse['status'];

export function useMerchantSession() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setMe(null);
      setReady(true);
      return;
    }
    try {
      const profile = await api.getMe(token);
      setMe(profile);
      setError(null);
    } catch (err) {
      setMe(null);
      setError(err instanceof Error ? err.message : 'Could not load profile');
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    window.addEventListener('auth-changed', refresh);
    window.addEventListener('merchant-changed', refresh);
    return () => {
      window.removeEventListener('auth-changed', refresh);
      window.removeEventListener('merchant-changed', refresh);
    };
  }, [refresh]);

  const verification = me?.merchantVerification;
  const status: MerchantStatus = verification?.status ?? 'none';

  return {
    me,
    role: me?.role ?? 'guest',
    status,
    businessName: verification?.tradeName ?? verification?.legalName ?? '',
    refId: verification?.refId ?? '',
    ready,
    error,
    refresh,
  };
}

export function notifyMerchantChanged() {
  window.dispatchEvent(new Event('merchant-changed'));
}
