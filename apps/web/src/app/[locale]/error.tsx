'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { GuestChrome } from '@/components/GuestChrome';
import { Icon } from '@/components/guest/ui';
import { SystemState } from '@/components/system/SystemState';

/** Anything that throws while rendering a page lands here instead of a blank screen. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('system.server');
  const code = `ERR-AB-${(error.digest ?? String(Date.now())).replace(/\D/g, '').slice(-4).padStart(4, '0')}`;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <GuestChrome>
      <div className="g-wrap sys-page">
        <SystemState
          kind="server"
          chip={t('chip')}
          tag={t('tag')}
          title={t('title')}
          body={t('body', { code })}
          actions={
            <>
              <button type="button" className="g-btn g-btn--lg" onClick={() => reset()}>
                <Icon name="refresh" />
                {t('retry')}
              </button>
              <a className="g-btn g-btn--ghost g-btn--lg" href={`mailto:support@abyssiniabooking.et?subject=${encodeURIComponent(code)}`}>
                <Icon name="support_agent" />
                {t('support')}
              </a>
            </>
          }
        />
      </div>
    </GuestChrome>
  );
}
