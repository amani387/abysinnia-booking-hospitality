/**
 * Gregorian → Ethiopian calendar (Amete Mihret), via the Julian day number.
 * Ethiopian years have 12 months of 30 days and a 13th month (Pagume) of 5 or 6 days.
 */
const EPOCH = 1723856;

const MONTHS_EN = [
  'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit',
  'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume',
];
const MONTHS_AM = [
  'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት',
  'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን',
];

export type EthiopianDate = { year: number; month: number; day: number };

function toJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

/** Uses the calendar date as written (YYYY-MM-DD), or the local date of a Date. */
export function toEthiopian(date: Date | string): EthiopianDate {
  let y: number, m: number, d: number;
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    [y, m, d] = date.split('-').map(Number) as [number, number, number];
  } else {
    const dt = typeof date === 'string' ? new Date(date) : date;
    y = dt.getFullYear();
    m = dt.getMonth() + 1;
    d = dt.getDate();
  }
  const jdn = toJdn(y, m, d);
  const r = (jdn - EPOCH) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  return {
    year: 4 * Math.floor((jdn - EPOCH) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460),
    month: Math.floor(n / 30) + 1,
    day: (n % 30) + 1,
  };
}

export function ethiopianMonthName(month: number, locale = 'en'): string {
  return (locale === 'am' ? MONTHS_AM : MONTHS_EN)[month - 1] ?? '';
}

/** "Hidar 28, 2019 EC" / "ኅዳር 28 ቀን 2019 ዓ.ም." */
export function formatEthiopian(date: Date | string, locale = 'en'): string {
  const e = toEthiopian(date);
  return locale === 'am'
    ? `${ethiopianMonthName(e.month, 'am')} ${e.day} ቀን ${e.year} ዓ.ም.`
    : `${ethiopianMonthName(e.month)} ${e.day}, ${e.year} EC`;
}

/** "Hidar 28–29, 2019 EC", collapsing the shared month and year. */
export function formatEthiopianRange(from: Date | string, to: Date | string, locale = 'en'): string {
  const a = toEthiopian(from);
  const b = toEthiopian(to);
  if (a.year === b.year && a.month === b.month && locale !== 'am') {
    return a.day === b.day
      ? formatEthiopian(from, locale)
      : `${ethiopianMonthName(a.month)} ${a.day}–${b.day}, ${a.year} EC`;
  }
  return `${formatEthiopian(from, locale)} – ${formatEthiopian(to, locale)}`;
}
