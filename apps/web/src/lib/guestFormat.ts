import { formatEthiopian, formatEthiopianRange } from './ethiopianDate';

const DAY_MS = 86_400_000;

/** Mirrors the API's priceReservation: the server's figure is what is charged. */
export function priceReservation(rate: number, category: string | undefined, checkIn: string, checkOut: string) {
  const units = category === 'dine' ? 1 : Math.max(1, Math.ceil((Date.parse(checkOut) - Date.parse(checkIn)) / DAY_MS) || 1);
  const subtotal = rate * units;
  const serviceFee = Math.round(subtotal * 0.07);
  const vat = Math.round((subtotal + serviceFee) * 0.15);
  return { units, subtotal, serviceFee, vat, total: subtotal + serviceFee + vat };
}

export function etb(amount: number | undefined | null): string {
  return `${Math.round(amount ?? 0).toLocaleString('en-US')} ETB`;
}

/** Booking reference shown to guests and venues: AB-3F9C21. */
export function bookingRef(id?: string): string {
  return `AB-${(id ?? '').replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

function datePart(value: string): string {
  return value.slice(0, 10);
}

/** "Dec 7–8, 2026" */
export function formatRange(from: string, to: string, locale = 'en'): string {
  const a = new Date(`${datePart(from)}T12:00:00`);
  const b = new Date(`${datePart(to)}T12:00:00`);
  const loc = locale === 'am' ? 'am-ET' : 'en-US';
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    const month = a.toLocaleDateString(loc, { month: 'short' });
    return a.getDate() === b.getDate()
      ? `${month} ${a.getDate()}, ${a.getFullYear()}`
      : `${month} ${a.getDate()}–${b.getDate()}, ${a.getFullYear()}`;
  }
  const f = (d: Date) => d.toLocaleDateString(loc, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${f(a)} – ${f(b)}`;
}

export function formatDate(value: string, locale = 'en'): string {
  return new Date(`${datePart(value)}T12:00:00`).toLocaleDateString(locale === 'am' ? 'am-ET' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ecRange(from: string, to: string, locale = 'en'): string {
  return formatEthiopianRange(datePart(from), datePart(to), locale);
}

export function nightsBetween(from: string, to: string): number {
  return Math.max(1, Math.round((Date.parse(datePart(to)) - Date.parse(datePart(from))) / DAY_MS));
}

/** The time a stay or table starts, as the venue's wall clock shows it (stays are stored at 14:00 / 11:00 UTC+0). */
export function clockTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** Free cancellation ends 24 hours before check-in for flexible and moderate policies. */
/** Last moment a cancellation gets a full refund (flexible: 24 h before check-in, moderate: 5 days); null if never. */
export function freeCancellationUntil(checkIn: string, policy?: string): Date | null {
  if (policy === 'non_refundable') return null;
  return new Date(Date.parse(checkIn) - (policy === 'moderate' ? 5 : 1) * DAY_MS);
}

/** Share of the amount paid that comes back if cancelled now. Mirrors apps/api/src/lib/pricing.ts → refundShare. */
export function refundShare(checkIn: string, policy?: string, now = Date.now()): number {
  const hours = (Date.parse(checkIn) - now) / 3_600_000;
  if (policy === 'non_refundable' || hours < 24) return 0;
  if (policy === 'moderate') return hours >= 120 ? 1 : 0.5;
  return 1;
}

export function directionsUrl(name?: string, area?: string, lat?: number, lng?: number): string {
  const q = lat != null && lng != null ? `${lat},${lng}` : `${name ?? ''} ${area ?? ''} Addis Ababa`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.trim())}`;
}

export const FALLBACK_PHOTO: Record<string, string> = {
  dine: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=70',
  stay: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=70',
};

export function photoFor(url: string | undefined, category?: string): string {
  return url || FALLBACK_PHOTO[category === 'dine' ? 'dine' : 'stay']!;
}

/** Gregorian + Ethiopian date and the local time, as the status designs show it. */
export function stampBoth(iso: string | undefined, locale: string) {
  if (!iso) return '';
  const date = new Date(iso);
  const loc = locale === 'am' ? 'am-ET' : 'en-US';
  const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `${date.toLocaleDateString(loc, { month: 'short', day: 'numeric', year: 'numeric' })} (${formatEthiopian(ymd, locale)}) · ${date.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' })}`;
}
