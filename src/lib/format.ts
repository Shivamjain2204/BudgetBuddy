// Formats a number in Indian style: 125000 -> ₹1,25,000
export function formatINR(value: number): string {
  const negative = value < 0;
  const abs = Math.abs(value);
  const rounded = Math.round(abs * 100) / 100;
  const [intPart, decPart] = rounded.toFixed(2).split('.');

  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${last3}`;
  }

  const decimals = decPart === '00' ? '' : `.${decPart}`;
  return `${negative ? '-' : ''}₹${grouped}${decimals}`;
}

// Short form for chart labels: 1500 -> ₹1.5k, 250000 -> ₹2.5L
export function formatShortINR(value: number): string {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${Math.round(value)}`;
}

// Date as YYYY-MM-DD in the phone's local time
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function firstOfMonth(d: Date = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

export function isCurrentMonth(d: Date): boolean {
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function isFutureMonth(d: Date): boolean {
  return firstOfMonth(d) > firstOfMonth(new Date());
}

// First day of the month, e.g. 2026-12-01
export function monthStart(d: Date = new Date()): string {
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
}

// First day of the next month, used as an "up to" limit in queries
export function nextMonthStart(d: Date = new Date()): string {
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 1));
}

export function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));

export function monthLabel(d: Date = new Date()): string {
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function daysLeftInMonth(d: Date = new Date()): number {
  return daysInMonth(d) - d.getDate() + 1; // including today
}

// "2026-12-14" -> "Today", "Yesterday" or "14 Dec"
export function friendlyDate(iso: string): string {
  const today = toISODate(new Date());
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (iso === today) return 'Today';
  if (iso === toISODate(y)) return 'Yesterday';
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${SHORT_MONTHS[m - 1]}`;
}

export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}
