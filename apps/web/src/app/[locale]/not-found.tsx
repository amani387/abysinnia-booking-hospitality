'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { GuestChrome } from '@/components/GuestChrome';
import { Icon } from '@/components/guest/ui';
import { SystemState } from '@/components/system/SystemState';

export default function NotFound() {
  const t = useTranslations('system.notFound');
  const { locale } = useParams<{ locale: string }>();
  return (
    <GuestChrome>
      <div className="g-wrap sys-page">
        <SystemState
          kind="notFound"
          chip={t('chip')}
          tag={t('tag')}
          title={t('title')}
          body={t('body')}
          actions={
            <Link href={`/${locale ?? 'en'}`} className="g-btn g-btn--lg">
              <Icon name="home" />
              {t('action')}
            </Link>
          }
        />
      </div>
    </GuestChrome>
  );
}
