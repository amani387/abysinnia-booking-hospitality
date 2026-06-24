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
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservation_locks', filter: `business_id=eq.${propertyId}` },
        () => onUpdate(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `business_id=eq.${propertyId}` },
        () => onUpdate(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [propertyId, onUpdate]);
}
