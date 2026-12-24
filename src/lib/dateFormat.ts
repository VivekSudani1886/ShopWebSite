/**
 * Centralized Date & Time Formatting Utilities
 * All operations strictly follow Indian Standard Time (IST - Asia/Kolkata +05:30)
 */

export function toDateObj(d: Date | string | null | undefined): Date | null {
  if (!d) return null;
  const dt = typeof d === 'string' ? new Date(d) : d;
  return isNaN(dt.getTime()) ? null : dt;
}

/**
 * Format: 24/11/2026 (DD/MM/YYYY)
 */
export function formatLedgerDate(d: Date | string | null | undefined): string {
  const dt = toDateObj(d);
  if (!dt) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt);
}

const EN_SHORT_TO_GU_WEEKDAY: Record<string, string> = {
  Sun: 'રવિ',
  Mon: 'સોમ',
  Tue: 'મંગળ',
  Wed: 'બુધ',
  Thu: 'ગુરુ',
  Fri: 'શુક્ર',
  Sat: 'શનિ',
};

export function getShortWeekday(dt: Date, isGu = false): string {
  const enShort = dt.toLocaleDateString('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
  });
  return isGu ? (EN_SHORT_TO_GU_WEEKDAY[enShort] ?? enShort) : enShort;
}

/**
 * Format: Tue, 09:08 am (or Gujarati short weekday when isGu=true)
 */
export function formatLedgerTime(d: Date | string | null | undefined, isGu = false): string {
  const dt = toDateObj(d);
  if (!dt) return '-';
  const weekday = getShortWeekday(dt, isGu);
  const time = dt.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${weekday}, ${time}`;
}

/**
 * Format: 24 Nov 2026, Tue, 09:08 am
 */
export function formatDateTime(d: Date | string | null | undefined): string {
  const dt = toDateObj(d);
  if (!dt) return '-';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Format: Tue, 24 Nov 2026
 */
export function formatDateWithDay(d: Date | string | null | undefined): string {
  const dt = toDateObj(d);
  if (!dt) return '';
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Format for single-line display: 24 Nov 2026, 09:08 AM
 */
export function formatIST(date: Date | string | null | undefined): string {
  const dt = toDateObj(date);
  if (!dt) return '-';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

