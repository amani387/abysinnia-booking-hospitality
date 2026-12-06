export const DAY_MS = 24 * 60 * 60 * 1000;
export const SERVICE_FEE_RATE = 0.07;
export const VAT_RATE = 0.15;

/**
 * Server-side price of a reservation. Stays are charged per night (at least one); dine spots once.
 * VAT applies to the subtotal plus the service fee. Amounts are whole birr.
 */
export function priceReservation(roomPrice: number, category: string, checkIn: string, checkOut: string) {
  const units = category === 'dine' ? 1 : Math.max(1, Math.ceil((Date.parse(checkOut) - Date.parse(checkIn)) / DAY_MS));
  const subtotal = roomPrice * units;
  const serviceFee = Math.round(subtotal * SERVICE_FEE_RATE);
  const vat = Math.round((subtotal + serviceFee) * VAT_RATE);
  return { units, subtotal, serviceFee, vat, total: subtotal + serviceFee + vat };
}

export type CancellationPolicy = 'flexible' | 'moderate' | 'non_refundable';

/**
 * Refund rules, set per property by its merchant. The web app shows the same rules
 * (apps/web/src/lib/guestFormat.ts → refundShare), so keep the two in step.
 * - flexible: full refund until 24 h before check-in, nothing after.
 * - moderate: full refund until 5 days before, half until 24 h before, nothing after.
 * - non_refundable: nothing.
 */
export function refundShare(policy: string | null | undefined, hoursUntilCheckIn: number): number {
  if (policy === 'non_refundable' || hoursUntilCheckIn < 24) return 0;
  if (policy === 'moderate') return hoursUntilCheckIn >= 120 ? 1 : 0.5;
  return 1;
}

export function refundFor(policy: string | null | undefined, amountPaid: number, hoursUntilCheckIn: number): number {
  return Math.round(amountPaid * refundShare(policy, hoursUntilCheckIn));
}
