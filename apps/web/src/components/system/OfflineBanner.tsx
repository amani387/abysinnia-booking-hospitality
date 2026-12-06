'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/guest/ui';
import './system.css';

/** Event other parts of the app can listen to, to refetch after the connection comes back. */
export const BACK_ONLINE = 'ab-back-online';

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

/** Sticky "You are offline" bar, and a short "Back online" toast when the connection returns. */
export function OfflineBanner({ context }: { context?: string }) {
  const t = useTranslations('system.offline');
  const online = useOnline();
  const wasOffline = useRef(false);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    window.dispatchEvent(new Event(BACK_ONLINE));
    setToast(true);
    const id = window.setTimeout(() => setToast(false), 4000);
    return () => window.clearTimeout(id);
  }, [online]);

  return (
    <>
      {!online && (
        <div className="sys-offline" role="status">
          <div className="g-wrap sys-offline__inner">
            <Icon name="wifi_off" />
            {context ?? t('banner')}
            <button type="button" onClick={() => window.location.reload()}>
              {t('retry')}
            </button>
          </div>
        </div>
      )}
      {toast && (
        <div className="sys-toast" role="status">
          <Icon name="check_circle" />
          {t('back')}
        </div>
      )}
    </>
  );
}
