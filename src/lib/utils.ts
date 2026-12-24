/**
 * Convert any Gujarati digits (૦-૯) in a string or number to English digits (0-9).
 * Single centralized implementation for the entire project.
 */
export function toEnglishDigits(val: string | number | undefined | null): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  return str.replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - 2790));
}

export const ensureEnglishDigits = toEnglishDigits;

export function formatIST(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatDateTimeWithDay(d: Date | string = new Date()): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  if (isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

// Auto-generate Bill Name in format: BILL_customername_ddmmyyyy_hhmmss (Asia/Kolkata)
export function generateAutoBillNumber(d: Date | string = new Date(), customerName?: string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const validDate = isNaN(date.getTime()) ? new Date() : date;

  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(validDate);
  const m: Record<string, string> = {};
  parts.forEach((p) => {
    m[p.type] = p.value;
  });

  const day = m['day'] || '01';
  const month = m['month'] || '01';
  const year = m['year'] || '2026';
  const hour = m['hour'] || '00';
  const minute = m['minute'] || '00';
  const second = m['second'] || '00';

  const ddmmyyyy = `${day}${month}${year}`;
  const hhmmss = `${hour}${minute}${second}`;

  const sanitizedName = (customerName || '')
    .trim()
    .replace(/[^\w\u0A80-\u0AFF]/g, '')
    .replace(/\s+/g, '');

  if (sanitizedName) {
    return `BILL_${sanitizedName}_${ddmmyyyy}_${hhmmss}`;
  }

  return `BILL_${ddmmyyyy}_${hhmmss}`;
}

export function generateAutoInvoiceNumber(d: Date | string = new Date()): string {
  return generateAutoBillNumber(d).replace(/^BILL_/, 'BILL_INVOICE_');
}

export function formatInvoiceNumber(billNumber: string, billDate: Date | string): string {
  if (billNumber.startsWith('BILL_INVOICE_') || billNumber.startsWith('KSA_INVOICE_')) return billNumber;
  const existingTimestamp = billNumber.match(/(\d{8}_\d{6})$/)?.[1];
  const generatedNumber = generateAutoInvoiceNumber(billDate);
  const generatedTimestamp = generatedNumber.slice('BILL_INVOICE_'.length);
  return `BILL_INVOICE_${existingTimestamp || generatedTimestamp}`;
}
