'use client';

import { useParams } from 'next/navigation';
import { FloorBuilder } from '@/components/floor/FloorBuilder';

/** Merchant floor-map builder: full-screen editor for walls, spots, fixed features and floors. */
export default function FloorPlanBuilderPage() {
  const { id } = useParams<{ locale: string; id: string }>();
  return <FloorBuilder propertyId={id} />;
}
