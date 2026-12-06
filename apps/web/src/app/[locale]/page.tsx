'use client';

import { Suspense } from 'react';
import { GuestLanding } from '@/components/GuestLanding';

export default function HomePage() {
  return (
    <Suspense>
      <GuestLanding />
    </Suspense>
  );
}
