'use client';

import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';

export function IntlProvider({
  locale,
  messages,
  children,
}: {
  locale: string;
  messages: Record<string, unknown>;
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Africa/Addis_Ababa">
      {children}
    </NextIntlClientProvider>
  );
}
