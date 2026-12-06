'use client';

import { useEffect } from 'react';
import { getSupabaseClient } from '@/lib/supabase-client';

/** Refetch property when locks or bookings change (Supabase Realtime). */
export function useFloorPlanRealtime(propertyId: string | undefined, onUpdate: () => void) {
  useEffect(() => {
    if (!propertyId) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`floorplan-${propertyId}`)
      // floor_activity is touched by a trigger whenever a booking or lock on this property changes. It
      // carries no personal data, unlike the bookings and locks tables, which are not public.
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'floor_activity', filter: `business_id=eq.${propertyId}` },
        () => onUpdate(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [propertyId, onUpdate]);
}
