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
