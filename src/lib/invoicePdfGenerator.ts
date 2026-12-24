import { getProductName, getVariantName } from '@/lib/catalogTranslations';
import { toEnglishDigits, ensureEnglishDigits } from '@/lib/utils';
import { getCustomerDisplayName, getCustomerDisplayAddress } from '@/lib/customerDisplay';
import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from '@/lib/shopSettings';

export type BillLanguage = 'en' | 'gu';
export type InvoiceLayoutMode = 'single' | 'double';

export interface InvoiceItemData {
  productId?: string | null;
  productName: string;
  productNameGu?: string | null;
  rawProductName?: string;
  variantName?: string | null;
  variantNameGu?: string | null;
  rawVariantName?: string | null;
  pcs?: string | number | null;
  mrp?: string | number | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isUnavailable?: boolean;
  includeUnavailablePrice?: boolean;
  isPreviousPurchase?: boolean;
  sourceDate?: string | null;
}

export interface InvoiceColumnSettings {
  showIndex?: boolean;    // # (Serial No)
  showProduct?: boolean;  // Product Name
  showVariant?: boolean;  // Variant / Pack
  showQty?: boolean;      // Quantity
  showRate?: boolean;     // Unit Rate
  showAmount?: boolean;   // Total Amount
}

export const DEFAULT_INVOICE_COLUMN_SETTINGS: Required<InvoiceColumnSettings> = {
  showIndex: true,
  showProduct: true,
  showVariant: true,
  showQty: true,
  showRate: true,
  showAmount: true,
};

export const OWNER_PRINT_COLUMNS_STORAGE_KEY = 'owner_bill_print_columns';
export const OWNER_PRINT_LAYOUT_STORAGE_KEY = 'owner_bill_print_layout';
export const OWNER_PRINT_GST_STORAGE_KEY = 'owner_bill_print_gst';

export interface InvoiceGstSettings {
  showOurGst?: boolean;
  ourGstNumber?: string;
  showCustomerGst?: boolean;
  customerGstNumber?: string;
}

export const DEFAULT_INVOICE_GST_SETTINGS: Required<InvoiceGstSettings> = {
  showOurGst: false,
  ourGstNumber: '',
  showCustomerGst: false,
  customerGstNumber: '',
};

export interface InvoiceData {
  billNumber: string;
  billDate: string | Date;
  customerName: string;
  customerNameGu?: string | null;
  customerPhone: string;
  customerAddress?: string | null;
  customerAddressGu?: string | null;
  customerGstNumber?: string | null;
  items: InvoiceItemData[];
  subtotal: number;
  previousBalance: number;
  currentBillAmount: number;
  paymentReceived: number;
  finalBalance: number;
  paymentMethod: string;
  settledAt?: string | Date | null;
  notes?: string | null;
  language?: BillLanguage;
  layoutMode?: InvoiceLayoutMode;
  isEstimate?: boolean;
  columnSettings?: InvoiceColumnSettings;
  gstSettings?: InvoiceGstSettings;
  shop?: ShopSettingsData;
}

/**
 * Formats product name for the requested language (pure English or pure Gujarati).
 */
export function formatProductForLanguage(
  rawName: string | null | undefined,
  lang: BillLanguage = 'en',
  customNameGu?: string | null
): string {
  const name = String(rawName || '').trim();
  if (!name) return '';

  if (lang === 'gu') {
    if (customNameGu && customNameGu.trim()) {
      return toEnglishDigits(customNameGu.trim());
    }
    return getProductName(name, 'gu', customNameGu) || name;
  }

  // Normal case as in DB, no TitleCase or CamelCase mutations
  return name;
}

/**
 * Extracts clean numerical MRP per piece (e.g. "5", "10", "25").
 */
export function extractMrpNumber(
  mrp: string | number | null | undefined,
  rawVariant: string | null | undefined
): string {
  let val = mrp;
  if (!val && rawVariant) {
    const rawStr = String(rawVariant);
    const mrpMatch =
      rawStr.match(/(?:mrp[:\s]*[₹]?\s*|[₹]\s*)(\d+(?:\.\d+)?)/i) ||
      rawStr.match(/(\d+(?:\.\d+)?)\s*[₹]?\s*(?:mrp|\/pc|\/pcs|\/piece|mrp\/pc|mrp\/pcs|નંગ)/i) ||
      rawStr.match(/(\d+(?:\.\d+)?)\s*₹/i);
    if (mrpMatch) {
      val = mrpMatch[1];
    }
  }
  if (!val) return '';
  const cleaned = ensureEnglishDigits(String(val))
    .trim()
    .replace(/^mrp[:\s]*/i, '')
    .replace(/[₹]/g, '')
    .trim();
  const numMatch = cleaned.match(/\d+(?:\.\d+)?/);
  if (!numMatch) return '';
  const numStr = numMatch[0];
  const numVal = parseFloat(numStr);
  return !isNaN(numVal) && numVal % 1 === 0 ? Math.floor(numVal).toString() : numStr;
}

/**
 * Strictly removes any variantName + Pcs corruptions (e.g. "PacketPcs" -> "Packet", "PackPcs" -> "Pack", "BoxPcs" -> "Box").
 * Guarantees no variant name ever has "pcs" or "pieces" glued onto it.
 */
export function cleanCorruptedVariantPcs(s: string | null | undefined): string {
  if (!s) return '';
  return String(s)
    .replace(/\b(packet|pack|box|tin|pouch|bag|strip|bottle|sachet|parcel|jar|can|kg|gm|ml|liter)s?[-–_./\s]*(?:pcs|pieces?|pc)\b/gi, '$1')
    .replace(/\b([a-zA-Z]{3,})(?:pcs|pieces?)\b/gi, '$1')
    .replace(/(પેકેટ|પેક|બોક્સ|બોક્ષ|ડબ્બો|પાઉચ|થેલો|પટ્ટી|બાંધો|ગાલ્લુ|બોટલ|પાર્સલ)\s*[-–_./]?\s*(?:pcs|pieces?|pc|નંગ)\b/gi, '$1')
    .replace(/(પેકેટ|પેક|બોક્સ|બોક્ષ|ડબ્બો|પાઉચ|થેલો|પટ્ટી|બાંધો|ગાલ્લુ|બોટલ|પાર્સલ)નંગ/g, '$1')
    .trim();
}

/**
 * Extracts clean base variant name without piece counts, MRPs, or leftover parenthetical fragments.
 */
export function extractBaseVariantName(rawVariant: string | null | undefined): string {
  if (!rawVariant) return '';
  let s = String(rawVariant).trim();

  // Strip corrupt variantName+Pcs first
  s = cleanCorruptedVariantPcs(s);

  // 1. Remove compound (pcs ... mrp) or any parentheses blocks with units/currency
  s = s.replace(/\s*\([^)]*(?:mrp|pcs?|pieces?|bottles?|બોટલ|નંગ|parcels?|પાર્સલ|\/pc|₹|\$)[^)]*\)/gi, '');

  // 2. Remove piece counts with hyphen/bullet/slash FIRST so it never gets partially eaten by MRP regex!
  s = s.replace(/\s*[-–•·/]\s*\d+\s*(?:pcs?|pieces?|bottles?|બોટલ|નંગ|parcels?|પાર્સલ)\b/gi, '');

  // 3. Remove MRP with hyphen/bullet/slash (MUST explicitly contain ₹ or mrp)
  s = s.replace(/\s*[-–•·/]\s*(?:mrp[:\s]*[₹]?|[₹]\s*)\d+(?:\.\d+)?(?:\s*(?:mrp|mrp\/pc|mrp\/pcs))?(?:\s*\/\s*(?:pc|pcs|piece|pieces|નંગ))?/gi, '');
  s = s.replace(/\s*[-–•·/]\s*\d+(?:\.\d+)?\s*[₹]?(?:\s*(?:mrp|mrp\/pc|mrp\/pcs))(?:\s*\/\s*(?:pc|pcs|piece|pieces|નંગ))?/gi, '');

  // 4. Remove any remaining corrupted fragments like /pc, /pcs, •/pc, •₹/pc), /pc)
  s = s.replace(/[-–•·,]*\s*[₹]?\s*\/\s*(?:pc|pcs|piece|pieces|નંગ)\)?/gi, '');
  s = s.replace(/\s*\(?\s*[₹]?\s*\/\s*(?:pc|pcs|piece|pieces|નંગ)\)?/gi, '');

  // 5. Remove standalone trailing pieces/pcs with or without digits
  s = s.replace(/\s*[-–•·]\s*(?:\d+\s*)?(?:pcs?|pieces?|bottles?|બોટલ|નંગ)\s*$/gi, '');

  // 6. Clean corrupt joined strings again after stripping
  s = cleanCorruptedVariantPcs(s);

  // 7. Remove empty parens and trailing punctuation
  s = s.replace(/\s*\(\s*\)/g, '');
  s = s.replace(/\s*[-–•·,]+$/, '');
  return s.trim();
}

/**
 * Formats variant/pack label cleanly in the requested language.
 * Guarantees FULL variant name with pack name, piece count, and optional MRP per piece.
 * E.g. "1 Packet (30 Pcs • ₹5 MRP/PCS)" (Single Column) or "1 Packet (30 Pcs)" (Double Column).
 */
export function formatVariantForLanguage(
  rawVariant: string | null | undefined,
  pcs: string | number | null | undefined,
  lang: BillLanguage = 'en',
  customVariantNameGu?: string | null,
  mrp?: string | number | null | undefined,
  includeMrp: boolean = true
): string {
  const rawStr = String(rawVariant || '').trim();
  if (!rawStr && !pcs && (!includeMrp || !mrp)) {
    return lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack';
  }

  // 1. Extract piece count if not passed as separate argument
  let resolvedPcs = pcs;
  if (resolvedPcs && !/\d/.test(String(resolvedPcs))) {
    resolvedPcs = null;
  }
  if (!resolvedPcs && rawStr) {
    const pcsMatch = rawStr.match(/(\d+)\s*(pcs?|pieces?|bottles?|બોટલ|નંગ|parcels?|પાર્સલ)/i);
    if (pcsMatch) {
      resolvedPcs = pcsMatch[0].trim();
    }
  }

  // 2. Extract MRP if not passed as separate argument (only if includeMrp is true)
  let resolvedMrp = includeMrp ? mrp : null;
  if (includeMrp && !resolvedMrp && rawStr) {
    const mrpMatch =
      rawStr.match(/(?:mrp[:\s]*[₹]?\s*|[₹]\s*)(\d+(?:\.\d+)?)/i) ||
      rawStr.match(/(\d+(?:\.\d+)?)\s*[₹]?\s*\/\s*(?:pc|pcs|piece|pieces|નંગ)/i);
    if (mrpMatch) {
      resolvedMrp = mrpMatch[1].trim();
    }
  }

  // 3. Extract clean base name without pieces, MRP, or leftover punctuation
  let baseName = extractBaseVariantName(rawStr);

  // If baseName became empty because rawStr was just the piece count, handle cleanly
  if (!baseName && resolvedPcs && !rawStr.toLowerCase().includes('pack') && !rawStr.toLowerCase().includes('box')) {
    baseName = '';
  }

  // Localize baseName (Normal case directly from DB, no TitleCase conversion)
  let localizedBase = '';
  if (baseName) {
    if (lang === 'gu') {
      localizedBase = customVariantNameGu && customVariantNameGu.trim()
        ? toEnglishDigits(customVariantNameGu.trim())
        : getVariantName(baseName, 'gu', customVariantNameGu);
    } else {
      localizedBase = baseName;
    }
  }

  // Clean any remaining corruptions in localizedBase
  if (localizedBase) {
    localizedBase = cleanCorruptedVariantPcs(localizedBase);
  }

  // Format Piece Count in the target language
  let formattedPcs = '';
  if (resolvedPcs && /\d/.test(String(resolvedPcs))) {
    const cleanDigits = ensureEnglishDigits(String(resolvedPcs)).trim();
    const numMatch = cleanDigits.match(/\d+/);
    if (numMatch) {
      const numVal = numMatch[0];

      if (lang === 'gu') {
        if (/bottle|બોટલ/i.test(cleanDigits)) {
          formattedPcs = `${numVal} બોટલ`;
        } else if (/parcel|પાર્સલ/i.test(cleanDigits)) {
          formattedPcs = `${numVal} પાર્સલ`;
        } else {
          formattedPcs = `${numVal} નંગ`;
        }
      } else {
        if (/bottle|બોટલ/i.test(cleanDigits)) {
          formattedPcs = `${numVal} Bottles`;
        } else if (/parcel|પાર્સલ/i.test(cleanDigits)) {
          formattedPcs = `${numVal} Parcels`;
        } else {
          formattedPcs = `${numVal} Pcs`;
        }
      }
    }
  }

  // Format MRP per piece in the target language (e.g. "₹5 MRP/PCS" or "₹5 MRP/નંગ")
  let formattedMrp = '';
  if (includeMrp && resolvedMrp) {
    const rawVal = ensureEnglishDigits(String(resolvedMrp))
      .trim()
      .replace(/^mrp[:\s]*/i, '')
      .replace(/[₹]/g, '')
      .trim();
    if (rawVal) {
      const numMatch = rawVal.match(/\d+(?:\.\d+)?/);
      if (numMatch) {
        const parsed = parseFloat(numMatch[0]);
        const numClean = !isNaN(parsed) && parsed % 1 === 0 ? Math.floor(parsed).toString() : numMatch[0];
        formattedMrp = lang === 'gu'
          ? `₹${numClean} MRP/નંગ`
          : `₹${numClean} MRP/PCS`;
      }
    }
  }

  const result = (() => {
    if (localizedBase && formattedPcs && formattedMrp) {
      return `${localizedBase} (${formattedPcs} • ${formattedMrp})`;
    }
    if (localizedBase && formattedPcs) {
      return `${localizedBase} (${formattedPcs})`;
    }
    if (localizedBase && formattedMrp) {
      return `${localizedBase} (${formattedMrp})`;
    }
    if (localizedBase) {
      return localizedBase;
    }
    if (formattedPcs && formattedMrp) {
      return `${formattedPcs} • ${formattedMrp}`;
    }
    if (formattedPcs) {
      return formattedPcs;
    }
    if (formattedMrp) {
      return formattedMrp;
    }
    return lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack';
  })();

  return cleanCorruptedVariantPcs(result);
}

/**
 * Normalizes phone numbers so that any Gujarati digits (૦-૯) are converted to English digits (0-9).
 * Guarantees mobile numbers in all languages are always strictly displayed in English digits.
 */
// Normalizes phone numbers using shared utility
export { ensureEnglishDigits };

/**
 * Formats PDF filename strictly as:
 * - Bill: KSA_customername_ddmmyyyy_hhmmss.pdf
 * - Order Estimation: KSA_OE_customername_ddmmyyyy_hhmmss.pdf
 * In Gujarati, only customername changes to Gujarati; all other elements remain in English.
 */
export function formatPdfFilename(
  customerName: string,
  mobileNumber?: string,
  dateObj: Date = new Date(),
  isEstimate: boolean = false,
  billPrefix?: string
): string {
  const sanitizedName = (customerName || '')
    .trim()
    .replace(/[^\w\u0A80-\u0AFF]/g, '')
    .replace(/\s+/g, '') || 'Customer';

  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(dateObj);
  const partMap: Record<string, string> = {};
  parts.forEach((p) => {
    partMap[p.type] = p.value;
  });

  const year = partMap['year'] || '2026';
  const month = partMap['month'] || '01';
  const day = partMap['day'] || '01';
  const hour = partMap['hour'] || '00';
  const minute = partMap['minute'] || '00';
  const second = partMap['second'] || '00';

  const ddmmyyyy = `${day}${month}${year}`;
  const hhmmss = `${hour}${minute}${second}`;

  const basePrefix = (billPrefix || DEFAULT_SHOP_SETTINGS.billPrefix || 'BILL').replace(/[^A-Za-z0-9_-]/g, '') || 'BILL';
  const prefix = isEstimate ? `${basePrefix}_OE` : basePrefix;
  return `${prefix}_${sanitizedName}_${ddmmyyyy}_${hhmmss}.pdf`;
}

/**
 * Formats a clean date-time string in Asia/Kolkata timezone (+05:30 IST).
 */
export function formatKolkataDateTime(dateVal?: string | Date | null, lang: BillLanguage = 'en'): string {
  let d: Date;
  if (!dateVal) {
    d = new Date();
  } else if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal.trim())) {
    // If only date string YYYY-MM-DD was provided without time, attach current time in IST
    const [y, m, day] = dateVal.trim().split('-').map(Number);
    const now = new Date();
    d = new Date(Date.UTC(y, m - 1, day, now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()));
  } else {
    d = new Date(dateVal);
  }

  if (isNaN(d.getTime())) {
    d = new Date();
  }

  const locale = lang === 'gu' ? 'gu-IN' : 'en-IN';

  const dateFormatted = new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);

  const timeFormatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(d).toUpperCase();

  const cleanDate = ensureEnglishDigits(dateFormatted);
  const cleanTime = ensureEnglishDigits(timeFormatted);

  // return `${cleanDate}, ${cleanTime} IST (+05:30)`;
  return `(${cleanDate}, ${cleanTime})`;
}

/**
 * Builds standalone, pixel-perfect A4 printable HTML invoice.
 * Style: Single Ink-Saver B&W (Clean, zero colored ink waste, crisp typography).
 */
function formatBillAmt(val: number): string {
  const num = Number(val || 0);
  const rounded = Math.round(num * 100) / 100;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  return rounded.toLocaleString('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function generateInvoiceHtml(data: InvoiceData, options?: { colorTheme?: boolean }): string {
  const lang = data.language || 'en';
  const formattedDate = formatKolkataDateTime(data.billDate, lang);

  const isSettled = !data.isEstimate && data.finalBalance <= 0;
  const settledAtFormatted = isSettled && data.settledAt
    ? formatKolkataDateTime(data.settledAt, lang)
    : null;

  // Multilingual Payment Method Label
  const paymentMethodLabel = (() => {
    const pm = (data.paymentMethod || 'CASH').toUpperCase();
    if (lang === 'gu') {
      if (pm === 'CASH') return 'રોકડ';
      if (pm === 'UPI') return 'યુપીઆઈ';
      if (pm === 'BANK_TRANSFER') return 'બેંક ટ્રાન્સફર';
      if (pm === 'PENDING') return 'બાકી';
      return 'અન્ય';
    }
    if (pm === 'CASH') return 'Cash';
    if (pm === 'UPI') return 'UPI / Online';
    if (pm === 'BANK_TRANSFER') return 'Bank Transfer';
    if (pm === 'PENDING') return 'Pending';
    return 'Other';
  })();

  // Previous Balance Labels
  let prevBalLabel = lang === 'gu' ? 'અગાઉનું બાકી:' : 'Previous Due:';
  let prevBalText = `₹${formatBillAmt(Math.abs(data.previousBalance))}`;

  if (data.previousBalance > 0) {
    prevBalLabel = lang === 'gu' ? 'અગાઉનું બાકી:' : 'Previous Due:';
    prevBalText = `+ ₹${formatBillAmt(data.previousBalance)} ${lang === 'gu' ? 'બાકી' : 'Due'}`;
  } else if (data.previousBalance < 0) {
    prevBalLabel = lang === 'gu' ? 'અગાઉ જમા:' : 'Previous Credit:';
    prevBalText = `- ₹${formatBillAmt(Math.abs(data.previousBalance))} ${lang === 'gu' ? 'જમા' : 'Credit'}`;
  } else {
    prevBalLabel = lang === 'gu' ? 'અગાઉનું બેલેન્સ:' : 'Previous Balance:';
    prevBalText = '₹0';
  }

  // Final Balance Labels
  let finalBalLabel = lang === 'gu' ? 'આખરી હિસાબ:' : 'Final Balance:';
  let finalBalText = '₹0';

  if (data.finalBalance > 0) {
    finalBalLabel = lang === 'gu' ? 'આખરી બાકી રકમ:' : 'Final Outstanding Due:';
    finalBalText = `₹${formatBillAmt(data.finalBalance)} ${lang === 'gu' ? 'બાકી' : 'Due'}`;
  } else if (data.finalBalance < 0) {
    finalBalLabel = lang === 'gu' ? 'આખરી જમા રકમ:' : 'Final Available Credit:';
    finalBalText = `₹${formatBillAmt(Math.abs(data.finalBalance))} ${lang === 'gu' ? 'જમા' : 'Credit'}`;
  } else {
    finalBalLabel = lang === 'gu' ? 'આખરી બેલેન્સ:' : 'Final Balance:';
    finalBalText = lang === 'gu' ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ Fully Paid';
  }

  // Column Visibility Settings (configurable by owner)
  let colSettings = data.columnSettings;
  if (!colSettings && typeof window !== 'undefined' && !data.isEstimate) {
    try {
      const saved = localStorage.getItem(OWNER_PRINT_COLUMNS_STORAGE_KEY);
      if (saved) colSettings = JSON.parse(saved);
    } catch { }
  }

  const cols = {
    showIndex: colSettings?.showIndex !== false,
    showProduct: colSettings?.showProduct !== false,
    showVariant: colSettings?.showVariant !== false,
    showQty: colSettings?.showQty !== false,
    showRate: colSettings?.showRate !== false,
    showAmount: colSettings?.showAmount !== false,
  };

  const isEstimate = Boolean(data.isEstimate);

  // GST Settings (Our GSTIN & Customer GSTIN)
  let gstSettings = data.gstSettings;
  if (!gstSettings && typeof window !== 'undefined' && !isEstimate) {
    try {
      const savedGst = localStorage.getItem(OWNER_PRINT_GST_STORAGE_KEY);
      if (savedGst) gstSettings = JSON.parse(savedGst);
    } catch { }
  }
  const ourGstNumber =
    !isEstimate && gstSettings?.showOurGst && gstSettings?.ourGstNumber?.trim()
      ? gstSettings.ourGstNumber.trim().toUpperCase()
      : '';
  // Customer GSTIN must ONLY appear when that specific customer has a gstNumber in the database
  const customerGstNumber =
    !isEstimate && data.customerGstNumber?.trim()
      ? data.customerGstNumber.trim().toUpperCase()
      : '';

  // Dynamic layout: if items > 10, default to double column (unless layoutMode is explicitly specified)
  const layoutMode: InvoiceLayoutMode =
    data.layoutMode ||
    (data.items.length > 10
      ? 'double'
      : ((typeof window !== 'undefined'
        ? (localStorage.getItem(OWNER_PRINT_LAYOUT_STORAGE_KEY) as InvoiceLayoutMode)
        : null) || 'single'));
  const isDoubleColumn = layoutMode === 'double';

  const renderItemRow = (item: InvoiceItemData, idx: number, isDouble: boolean) => {
    const prodName = formatProductForLanguage(item.rawProductName || item.productName, lang, item.productNameGu);
    const mrpNum =
      extractMrpNumber(item.mrp, item.variantName) ||
      extractMrpNumber(item.mrp, item.rawVariantName);

    const isUnavailable = Boolean(item.isUnavailable);
    const isPriceExcluded = isUnavailable && item.includeUnavailablePrice === false;
    const unavailableBadgeHtml = isUnavailable
      ? ` <span class="unavailable-pill">${lang === 'gu' ? '[હાલમાં ઉપલબ્ધ નથી]' : '[CURRENTLY UNAVAILABLE]'}</span>`
      : '';

    // Both Single & Double Column: MRP tag pill right after product name (e.g. "Vimal Pan Masala <span class="mrp-pill">₹5</span>")
    // Pack / Variant column stays clean with variant name + (piece count if present) e.g. "1 Pack (30 Pcs)"
    const pillHtml = mrpNum ? ` <span class="mrp-pill">₹${mrpNum}</span>` : '';
    const productHtml = `<div class="prod-title">${prodName}${pillHtml}${unavailableBadgeHtml}</div>`;
    const varNameRaw = formatVariantForLanguage(
      item.variantName || item.rawVariantName,
      item.pcs,
      lang,
      item.variantNameGu,
      mrpNum,
      false
    );
    const varName = cleanCorruptedVariantPcs(varNameRaw);

    const origUnitPrice = Number(item.unitPrice || 0);
    const origTotalPrice = (item.totalPrice && Number(item.totalPrice) > 0)
      ? Number(item.totalPrice)
      : (item.quantity * origUnitPrice);

    const rateHtml = isPriceExcluded
      ? `<span class="line-through">₹${formatBillAmt(origUnitPrice)}</span> <strong style="color: #000000; margin-left: 2px;">₹0</strong>`
      : `₹${formatBillAmt(origUnitPrice)}`;

    const amtHtml = isPriceExcluded
      ? `<span class="line-through">₹${formatBillAmt(origTotalPrice)}</span> <strong style="color: #000000; margin-left: 2px;">₹0</strong>`
      : `₹${formatBillAmt(origTotalPrice)}`;

    return `
    <tr class="item-row ${isUnavailable ? 'unavailable-row' : ''}">
      ${cols.showIndex ? `<td class="col-idx">${idx}</td>` : ''}
      ${cols.showProduct ? `<td class="col-prod">${productHtml}</td>` : ''}
      ${cols.showVariant ? `<td class="col-variant"><span class="variant-badge">${varName}</span></td>` : ''}
      ${cols.showQty ? `<td class="col-qty">${item.quantity}</td>` : ''}
      ${cols.showRate ? `<td class="col-rate">${rateHtml}</td>` : ''}
      ${cols.showAmount ? `<td class="col-amt">${amtHtml}</td>` : ''}
    </tr>`;
  };

  // Separate Current Bill items vs Previous Purchase (Challan/Slip) items
  const currentItems = data.items.filter((it) => !it.isPreviousPurchase);
  const previousItems = data.items.filter((it) => Boolean(it.isPreviousPurchase));
  const orderedItems = [...currentItems, ...previousItems];
  const hasPreviousSection = previousItems.length > 0;

  const calcSectionTotal = (list: InvoiceItemData[]) =>
    list.reduce((sum, it) => {
      if (it.isUnavailable && it.includeUnavailablePrice === false) return sum;
      const lineTotal =
        it.totalPrice && Number(it.totalPrice) > 0
          ? Number(it.totalPrice)
          : Number(it.quantity || 0) * Number(it.unitPrice || 0);
      return sum + lineTotal;
    }, 0);

  const currentSubtotal = calcSectionTotal(currentItems);
  const prevSubtotal = calcSectionTotal(previousItems);

  const colCount =
    (cols.showIndex ? 1 : 0) +
    (cols.showProduct ? 1 : 0) +
    (cols.showVariant ? 1 : 0) +
    (cols.showQty ? 1 : 0) +
    (cols.showRate ? 1 : 0) +
    (cols.showAmount ? 1 : 0);

  const shop = data.shop || DEFAULT_SHOP_SETTINGS;
  const shopNameEn = shop.shopNameEn || DEFAULT_SHOP_SETTINGS.shopNameEn;
  const shopNameGu = shop.shopNameGu || shopNameEn;
  const ownerEn = shop.ownerNameEn || '';
  const ownerGu = shop.ownerNameGu || ownerEn;
  const taglineEn = shop.taglineEn || DEFAULT_SHOP_SETTINGS.taglineEn;
  const taglineGu = shop.taglineGu || taglineEn;
  const addressEn = shop.addressEn || '';
  const addressGu = shop.addressGu || addressEn;
  const contactPartsEn = [
    ownerEn ? `Proprietor: ${ownerEn}` : '',
    shop.phone ? `Phone: ${shop.phone}` : '',
  ].filter(Boolean).join(' • ');
  const contactPartsGu = [
    ownerGu ? `પ્રોપરાઇટર: ${ownerGu}` : '',
    shop.phone ? `ફોન: ${shop.phone}` : '',
  ].filter(Boolean).join(' • ');

  // Translations for layout elements
  const tDoc = {
    companyName: lang === 'gu' ? shopNameGu : shopNameEn.toUpperCase(),
    ownerName: lang === 'gu' ? ownerGu : ownerEn,
    companyTagline: lang === 'gu' ? taglineGu : taglineEn,
    companyContact: lang === 'gu' ? contactPartsGu : contactPartsEn,
    companyAddress: lang === 'gu' ? addressGu : addressEn,
    invoiceTitle: isEstimate
      ? (lang === 'gu' ? 'ઓર્ડર એસ્ટીમેટ' : 'ORDER ESTIMATE')
      : (lang === 'gu' ? 'બિલ / ઇન્વોઇસ' : 'TAX INVOICE / BILL'),
    billTo: lang === 'gu' ? 'ગ્રાહકની વિગત' : (isEstimate ? 'CUSTOMER DETAILS' : 'BILL TO (CUSTOMER DETAILS)'),
    invoiceInfo: isEstimate
      ? (lang === 'gu' ? 'એસ્ટીમેટ માહિતી' : 'ESTIMATE INFORMATION')
      : (lang === 'gu' ? 'બિલની માહિતી' : 'INVOICE INFORMATION'),
    customerPhone: lang === 'gu' ? 'મોબાઇલ:' : 'Phone:',
    customerAddress: lang === 'gu' ? 'સરનામું:' : 'Address:',
    dateTime: lang === 'gu' ? 'તારીખ અને સમય:' : 'Date & Time:',
    paymentMethod: lang === 'gu' ? 'ચુકવણી પદ્ધતિ:' : 'Payment Method:',
    totalLines: lang === 'gu' ? `${data.items.length} આઇટમ્સ` : `${data.items.length} lines`,
    totalItems: lang === 'gu' ? 'કુલ આઇટમ્સ:' : 'Total Items:',
    thNum: '#',
    thProduct: lang === 'gu' ? 'પ્રોડક્ટ' : 'PRODUCT',
    thVariant: lang === 'gu' ? 'પેકિંગ' : (isDoubleColumn ? 'PACK' : 'VARIANT / PACK'),
    thQty: lang === 'gu' ? 'જથ્થો' : 'QTY',
    thRate: lang === 'gu' ? 'ભાવ' : (isDoubleColumn ? 'RATE' : 'UNIT RATE'),
    thAmount: lang === 'gu' ? 'રકમ' : 'AMOUNT',
    notesTitle: isEstimate
      ? (lang === 'gu' ? 'જરૂરી માલ & ભાવ નોંધ:' : 'Requirement & Pricing Note:')
      : (lang === 'gu' ? 'નોંધ અને શરતો:' : 'Notes & Terms:'),
    noteText: isEstimate
      ? (lang === 'gu'
        ? 'ગ્રાહકના જરૂરી માલની યાદી અને આશરે અંદાજિત કિંમત (બજારભાવ મુજબ ફેરફાર થઈ શકે છે).'
        : 'Customer requirement list & approximate costing (rates may vary and are finalized on confirmation).')
      : (lang === 'gu'
        ? `${shopNameGu} દ્વારા બનાવેલ અધિકૃત બિલ.<br>હિસાબના સંદર્ભ માટે સાચવી રાખવું.`
        : `Official bill from ${shopNameEn}.<br>Please retain this invoice for account ledger reference.`),
    remark: lang === 'gu' ? 'બિલ નોંધ:' : 'Bill Remark:',
    subtotal: lang === 'gu' ? 'સબટોટલ (કુલ માલ):' : 'Subtotal (Items Total):',
    currentBill: lang === 'gu' ? 'ચાલુ બિલની રકમ:' : 'Current Bill Amount:',
    paymentReceived: lang === 'gu' ? `મળેલ રકમ (${paymentMethodLabel}):` : `Payment Received (${paymentMethodLabel}):`,
    footerLeft: isEstimate
      ? (lang === 'gu' ? `${shopNameGu} • ઓર્ડર એસ્ટીમેટ` : `${shopNameEn} • Order Estimate`)
      : (lang === 'gu' ? `${shopNameGu} • અધિકૃત બિલ` : `${shopNameEn} • Official Invoice`),
    footerRight: lang === 'gu'
      ? (shop.invoiceFooterGu || 'વ્યવહાર બદલ આભાર!')
      : (shop.invoiceFooterEn || 'Thank you for your business!'),
  };

  // Deduplicate remark so generic boilerplate notes never repeat the standard note above
  const trimmedRemark = (data.notes || '').trim();
  const isDuplicateStandardNote =
    !trimmedRemark ||
    /customer requirement list|approximate costing|wholesale rates may vary|ગ્રાહકના જરૂરી માલની યાદી|હોલસેલ ભાવ બજાર મુજબ/i.test(
      trimmedRemark
    );
  const customRemark = isDuplicateStandardNote ? '' : trimmedRemark;

  const resolvedCustomerName = getCustomerDisplayName(
    { name: data.customerName, nameGu: data.customerNameGu },
    lang
  );
  const resolvedCustomerAddress = getCustomerDisplayAddress(
    { address: data.customerAddress, addressGu: data.customerAddressGu },
    lang
  );

  const resolvedCustomerNameForFile =
    lang === 'gu' && data.customerNameGu?.trim()
      ? data.customerNameGu.trim()
      : (data.customerName || 'Customer');

  const pdfFilename = formatPdfFilename(
    resolvedCustomerNameForFile,
    data.customerPhone,
    data.billDate ? new Date(data.billDate) : new Date(),
    Boolean(data.isEstimate),
    data.shop?.billPrefix
  );
  const pdfTitleNoExt = pdfFilename.replace(/\.pdf$/i, '');
  const originBase = typeof window !== 'undefined' ? window.location.origin : '';
  const resolvedLogoUrl =
    shop.logoUrl && shop.logoUrl.startsWith('/') && originBase
      ? `${originBase}${shop.logoUrl}`
      : shop.logoUrl;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${originBase ? `<base href="${originBase}/">` : ''}
  <title>${pdfTitleNoExt}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 6mm 8mm 6mm 8mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      width: 100%;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Gujarati", "Nirmala UI", "Gujarati Sangam MN", "Shruti", sans-serif;
      color: #000000;
      line-height: 1.48;
      font-size: 12px;
    }
    .invoice-container {
      width: 100%;
      max-width: 800px;
      margin: 0 auto;
      border: 2px solid #000000;
      background: #ffffff;
      overflow: hidden;
    }

    /* INK-SAVER B&W HEADER */
    .header-bar {
      background: #ffffff;
      color: #000000;
      padding: 16px 20px 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #000000;
    }
    .header-left {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .company-title {
      font-size: 22px;
      font-weight: 900;
      color: #000000;
      letter-spacing: -0.3px;
    }
    .company-sub {
      font-size: 11px;
      color: #333333;
      font-weight: 700;
      margin-top: 1px;
    }
    .company-owner {
      font-size: 11.5px;
      color: #000000;
      font-weight: 800;
      margin-top: 2px;
    }
    .company-contact {
      font-size: 11px;
      color: #555555;
      margin-top: 2px;
    }
    .invoice-badge {
      background: #ffffff;
      border: 1.5px solid #000000;
      padding: 8px 12px;
      border-radius: 4px;
      text-align: right;
      flex-shrink: 0;
      max-width: 48%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .invoice-badge h2 {
      font-size: 11.5px;
      font-weight: 900;
      color: #000000;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .invoice-badge p {
      font-size: 11px;
      font-weight: 900;
      color: #000000;
      margin-top: 3px;
      line-height: 1.35;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    /* CUSTOMER & INVOICE METADATA */
    .meta-section {
      padding: 10px 20px;
      background: #ffffff;
      border-bottom: 1.5px solid #000000;
      display: flex;
      justify-content: space-between;
      gap: 20px;
    }
    .meta-box {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .meta-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #444444;
      margin-bottom: 3px;
      letter-spacing: 0.5px;
    }
    .meta-val-name {
      font-size: 14px;
      font-weight: 900;
      color: #000000;
    }
    .meta-val {
      font-size: 11.5px;
      color: #222222;
      margin-top: 2px;
    }

    /* PRODUCTS TABLE (COMMON & SINGLE COLUMN) */
    .table-container {
      padding: 10px 20px;
    }
    .table-container.double-col-container {
      padding: 6px 14px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    .th-row {
      background: #ffffff;
      color: #000000;
      border-top: 2px solid #000000;
      border-bottom: 2px solid #000000;
    }
    th {
      font-size: 11px;
      font-weight: 900;
      padding: 7px 8px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .col-idx { width: 30px; text-align: center; font-weight: 700; font-size: 11px; }
    .col-prod { text-align: left; }
    .col-variant { text-align: left; width: 25%; }
    .col-qty { width: 46px; text-align: center; font-weight: 900; }
    .col-rate { width: 82px; text-align: right; }
    .col-amt { width: 92px; text-align: right; font-weight: 900; }

    .item-row td {
      padding: 6.5px 8px;
      border-bottom: 1px solid #d1d5db;
      vertical-align: middle;
      font-size: 11.5px;
    }
    .prod-title {
      font-weight: 800;
      color: #000000;
      line-height: 1.45;
      padding: 1px 0;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .mrp-pill {
      display: inline-block;
      margin-left: 4px;
      padding: 1.5px 5.5px;
      font-size: 8px;
      font-weight: 900;
      line-height: 1.15;
      border-radius: 3px;
      background: #f1f5f9;
      color: #0f172a;
      border: 1px solid #94a3b8;
      vertical-align: middle;
      white-space: nowrap;
      letter-spacing: 0.2px;
      box-sizing: border-box;
    }
    .item-row.unavailable-row td {
      background-color: #f1f5f9 !important;
      border-top: 1px dashed #000000;
      border-bottom: 1px dashed #000000;
    }
    .unavailable-pill {
      display: inline-block;
      margin-left: 4px;
      padding: 1px 4.5px;
      font-size: 8px;
      font-weight: 900;
      line-height: 1.15;
      border-radius: 2px;
      background: #000000;
      color: #ffffff;
      border: 1px solid #000000;
      vertical-align: middle;
      white-space: nowrap;
      letter-spacing: 0.25px;
      box-sizing: border-box;
      text-transform: uppercase;
    }
    .dual-col-box .unavailable-pill {
      font-size: 7.5px;
      padding: 0.5px 3.5px;
    }
    .prev-purchase-pill {
      display: inline-block;
      margin-left: 4px;
      padding: 0.5px 4px;
      font-size: 7.5px;
      font-weight: 800;
      line-height: 1.15;
      border-radius: 2px;
      background: #f1f5f9;
      color: #000000;
      border: 1px solid #475569;
      vertical-align: middle;
      white-space: nowrap;
      text-transform: uppercase;
    }
    .purchase-sections-wrap {
      padding: 8px 14px 4px 14px;
    }
    .purchase-sections-wrap.single-col-wrap {
      padding: 10px 20px 4px 20px;
    }
    .purchase-section-card {
      width: 100%;
      box-sizing: border-box;
      border: 1.5px solid #000000;
      background: #ffffff;
    }
    .section-divider {
      margin: 8px 0;
      border-top: 1px dashed #9ca3af;
    }
    .section-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-sizing: border-box;
      width: 100%;
      background: #f3f4f6;
      color: #000000;
      font-weight: 900;
      font-size: 10px;
      letter-spacing: 0.3px;
      padding: 5px 10px;
      border-bottom: 1.5px solid #000000;
      text-transform: uppercase;
    }
    .section-count-tag {
      font-size: 9.5px;
      font-weight: 700;
      color: #374151;
      text-transform: none;
      letter-spacing: 0;
    }
    .section-total-bar {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      box-sizing: border-box;
      width: 100%;
      background: #f8fafc;
      color: #000000;
      font-weight: 700;
      font-size: 10.5px;
      padding: 5px 10px;
      border-top: 1.5px solid #000000;
    }
    .section-total-bar strong {
      font-size: 11.5px;
      font-weight: 900;
    }
    .purchase-section-card .table-container {
      padding: 0;
      margin: 0;
      border: none;
    }
    .purchase-section-card .th-row {
      border-top: none;
    }
    .purchase-section-card .dual-tables-grid {
      border: none;
      box-sizing: border-box;
      width: 100%;
    }
    .purchase-section-card tbody tr:last-child td {
      border-bottom: none;
    }
    .line-through {
      text-decoration: line-through;
      color: #4b5563;
    }
    .text-muted {
      color: #4b5563;
    }
    .excluded-tag {
      font-size: 8px;
      color: #dc2626;
      font-weight: 700;
      margin-left: 2px;
    }
    .variant-badge {
      display: inline-block;
      font-size: 11px;
      color: #222222;
      font-weight: 600;
      padding: 1px 0;
      line-height: 1.3;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    /* DOUBLE COLUMN LAYOUT STYLING (Compact side-by-side tables for long bills) */
    .dual-tables-grid {
      display: flex;
      width: 100%;
      box-sizing: border-box;
      border-top: 2px solid #000000;
      border-bottom: 2px solid #000000;
      border-left: 1.5px solid #000000;
      border-right: 1.5px solid #000000;
      align-items: stretch;
      background: #ffffff;
    }
    .dual-col-box {
      flex: 1;
      min-width: 0;
    }
    .dual-col-box.left-box {
      border-right: 2px solid #000000;
      padding-right: 2px;
    }
    .dual-col-box.right-box {
      padding-left: 2px;
    }
    .dual-col-box table {
      width: 100%;
      border-collapse: collapse;
    }
    .dual-col-box .th-row {
      border-top: none;
      border-bottom: 1.5px solid #000000;
    }
    .dual-col-box th {
      font-size: 9px;
      font-weight: 900;
      padding: 4px 3px;
      letter-spacing: 0.2px;
      line-height: 1.25;
    }
    .dual-col-box .col-idx { width: 16px; text-align: center; font-size: 8.5px; padding-left: 1px; padding-right: 1px; }
    .dual-col-box .col-prod { text-align: left; }
    .dual-col-box .col-variant { text-align: left; width: 22%; }
    .dual-col-box .col-qty { width: 30px; text-align: center; font-size: 9px; padding-left: 1px; padding-right: 1px; white-space: nowrap; }
    .dual-col-box .col-rate { width: 44px; text-align: right; font-size: 9px; }
    .dual-col-box .col-amt { width: 50px; text-align: right; font-size: 9px; font-weight: 900; }
    .dual-col-box .item-row td {
      padding: 2px 3px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
      font-size: 9px;
      line-height: 1.22;
    }
    .dual-col-box .prod-title {
      font-size: 9px;
      font-weight: 800;
      color: #000000;
      line-height: 1.25;
      padding: 0;
    }
    .dual-col-box .variant-badge {
      font-size: 8px;
      color: #333333;
      font-weight: 600;
      line-height: 1.2;
      padding: 0;
    }
    .dual-col-box .empty-row td {
      padding: 2px 3px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 9px;
      color: transparent;
      user-select: none;
    }

    /* SUMMARY & CALCULATION SECTION */
    .summary-section {
      padding: 10px 20px 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      border-top: 1.5px solid #000000;
    }
    .summary-notes {
      flex: 1;
      min-width: 0;
      font-size: 10.5px;
      color: #333333;
      border: 1px solid #000000;
      padding: 10px 12px;
      background: #ffffff;
      line-height: 1.45;
      word-break: break-word;
    }
    .summary-notes p {
      margin-bottom: 2px;
    }
    .summary-table {
      width: 45%;
      min-width: 225px;
      max-width: 305px;
      flex-shrink: 0;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    .summary-table td {
      padding: 4.5px 8px;
    }
    .summary-row-border {
      border-bottom: 1px solid #cccccc;
    }

    /* FINAL BALANCE ROW (Crisp, High Contrast Ink-Saver Highlighted Cell - No Extra Color) */
    .final-balance-row td {
      border-top: 2px solid #000000;
      border-bottom: 2px solid #000000;
      color: #000000;
      font-weight: 900;
      font-size: 13px;
      padding: 7px 10px;
    }
    .final-balance-row td.final-lbl-cell {
      border-left: 2px solid #000000;
      background: #ffffff;
      font-weight: 900;
      letter-spacing: -0.1px;
    }
    .final-balance-row td.final-amt-cell {
      border: 2px solid #000000;
      background: #f0f0f0;
      text-align: right;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: -0.2px;
      color: #000000;
    }

    /* FOOTER */
    .footer-bar {
      background: #ffffff;
      padding: 8px 20px;
      border-top: 1px solid #000000;
      font-size: 10px;
      color: #444444;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 6mm 8mm 6mm 8mm;
      }
      html, body {
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      .invoice-container {
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 auto !important;
        border: 2px solid #000000 !important;
        box-sizing: border-box !important;
      }
      .no-print { display: none !important; }
    }
    ${options?.colorTheme ? `
    /* B&W CLEAN BORDER THEME FOR SINGLE PNG IMAGE EXPORT (PDF stays untouched) */
    .invoice-container {
      border: 2px solid #000000;
    }
    .dual-tables-grid {
      border: none;
    }
    .dual-col-box.left-box {
      border-right: 2px solid #000000;
    }
    .dual-col-box .th-row,
    .th-row {
      border-top: 2px solid #000000;
      border-bottom: 2px solid #000000;
    }
    .item-row td {
      border-bottom: none;
    }
    .purchase-section-card,
    .earlier-section.purchase-section-card {
      border: none;
    }
    .section-banner,
    .earlier-section .section-banner {
      border-bottom: none;
    }
    ` : ''}
  </style>
</head>
<body>
  <div class="invoice-container">
    <!-- Top Header -->
    <div class="header-bar">
      <div class="header-left">
        <div style="display:flex;align-items:center;gap:10px;">
          ${resolvedLogoUrl ? `<img src="${resolvedLogoUrl}" alt="${tDoc.companyName}" crossorigin="anonymous" onerror="this.style.display='none'" style="height:38px;width:auto;object-fit:contain;" />` : ''}
          <div>
            <h1 class="company-title">${tDoc.companyName}</h1>
            ${tDoc.companyTagline ? `<p class="company-sub">${tDoc.companyTagline}</p>` : ''}
          </div>
        </div>
        ${tDoc.companyContact ? `<p class="company-owner">${tDoc.companyContact}</p>` : ''}
        ${tDoc.companyAddress ? `<p class="company-contact">${tDoc.companyAddress}</p>` : ''}
        ${ourGstNumber ? `<p class="company-owner" style="margin-top: 3px;">GSTIN: ${ourGstNumber}</p>` : ''}
      </div>
      <div class="invoice-badge">
        <h2>${tDoc.invoiceTitle}</h2>
        <p># ${pdfTitleNoExt}</p>
      </div>
    </div>

    <!-- Customer & Bill Metadata -->
    <div class="meta-section">
      <div class="meta-box">
        <div class="meta-title">${tDoc.billTo}</div>
        <div class="meta-val-name">${resolvedCustomerName}</div>
        <div class="meta-val">${tDoc.customerPhone} <strong>${ensureEnglishDigits(data.customerPhone)}</strong></div>
        ${resolvedCustomerAddress ? `<div class="meta-val">${tDoc.customerAddress} ${resolvedCustomerAddress}</div>` : ''}
        ${customerGstNumber ? `<div class="meta-val"><strong>GSTIN:</strong> ${customerGstNumber}</div>` : ''}
      </div>
      <div class="meta-box" style="text-align: right;">
        <div class="meta-title">${tDoc.invoiceInfo}</div>
        <div class="meta-val">${tDoc.dateTime} <strong>${formattedDate}</strong></div>
        ${!isEstimate ? `<div class="meta-val">${tDoc.paymentMethod} <strong>${paymentMethodLabel}</strong></div>` : ''}
        ${settledAtFormatted ? `<div class="meta-val" style="color: #166534;">${lang === 'gu' ? 'ચૂકવેલ સમય:' : 'Settled On:'} <strong>${settledAtFormatted}</strong></div>` : ''}
        <div class="meta-val">${tDoc.totalItems} <strong>${tDoc.totalLines}</strong></div>
      </div>
    </div>

    <!-- Products Section(s): Current Bill + Separate Previous Slip Section (if present) -->
    ${(() => {
      const renderThead = () => `
        <thead>
          <tr class="th-row">
            ${cols.showIndex ? `<th class="col-idx">${tDoc.thNum}</th>` : ''}
            ${cols.showProduct ? `<th class="col-prod">${tDoc.thProduct}</th>` : ''}
            ${cols.showVariant ? `<th class="col-variant">${tDoc.thVariant}</th>` : ''}
            ${cols.showQty ? `<th class="col-qty">${tDoc.thQty}</th>` : ''}
            ${cols.showRate ? `<th class="col-rate">${tDoc.thRate}</th>` : ''}
            ${cols.showAmount ? `<th class="col-amt">${tDoc.thAmount}</th>` : ''}
          </tr>
        </thead>`;

      const renderSectionTable = (sectionItems: InvoiceItemData[]) => {
        if (!isDoubleColumn) {
          const sRows = sectionItems.map((item, idx) => renderItemRow(item, idx + 1, false)).join('');
          return `
            <div class="table-container" style="${hasPreviousSection ? 'margin-bottom: 0;' : ''}">
              <table>
                ${renderThead()}
                <tbody>${sRows}</tbody>
              </table>
            </div>`;
        }
        const sMid = Math.ceil(sectionItems.length / 2);
        const sLeft = sectionItems.slice(0, sMid);
        const sRight = sectionItems.slice(sMid);
        const sLeftHtml = sLeft.map((item, idx) => renderItemRow(item, idx + 1, true)).join('');
        let sRightHtml = sRight.map((item, idx) => renderItemRow(item, sMid + idx + 1, true)).join('');
        if (sLeft.length > sRight.length) {
          const diff = sLeft.length - sRight.length;
          for (let i = 0; i < diff; i++) {
            sRightHtml += `<tr class="item-row empty-row"><td colspan="${colCount}">&nbsp;</td></tr>`;
          }
        }
        return `
          <div class="table-container double-col-container" style="${hasPreviousSection ? 'margin-bottom: 0;' : ''}">
            <div class="dual-tables-grid">
              <div class="dual-col-box left-box">
                <table>${renderThead()}<tbody>${sLeftHtml}</tbody></table>
              </div>
              <div class="dual-col-box right-box">
                <table>${renderThead()}<tbody>${sRightHtml}</tbody></table>
              </div>
            </div>
          </div>`;
      };

      if (!hasPreviousSection) {
        return renderSectionTable(orderedItems);
      }

      const firstSourceDate = previousItems.find((it) => it.sourceDate)?.sourceDate;
      let prevDateLabel = '';
      if (firstSourceDate) {
        try {
          prevDateLabel = ` (${new Date(firstSourceDate).toLocaleDateString(lang === 'gu' ? 'gu-IN' : 'en-IN', {
            day: '2-digit',
            month: 'short',
          })})`;
        } catch { }
      }

      const currentSectionHtml = currentItems.length > 0 ? `
        <div class="purchase-section-card current-section">
          <div class="section-banner">
            <span>${lang === 'gu' ? 'ચાલુ ખરીદી' : 'Current Purchase'}</span>
            <span class="section-count-tag">${lang === 'gu' ? `${currentItems.length} આઇટમ્સ` : `${currentItems.length} ${currentItems.length === 1 ? 'Item' : 'Items'}`}</span>
          </div>
          ${renderSectionTable(currentItems)}
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 5px 10px; border-top: 1.5px solid #cbd5e1; background: #f8fafc; font-size: 10.5px; font-weight: 800;">
            <span style="color: #334155;">${lang === 'gu' ? 'ચાલુ ખરીદી કુલ:' : 'Current Purchase Total:'}</span>
            <span style="color: ${options?.colorTheme ? '#1d4ed8' : '#000000'}; font-weight: 900;">₹${formatBillAmt(currentSubtotal)}</span>
          </div>
        </div>
      ` : '';

      const prevSectionHtml = `
        ${currentItems.length > 0 ? '<div class="section-divider"></div>' : ''}
        <div class="purchase-section-card earlier-section">
          <div class="section-banner">
            <span>${lang === 'gu' ? 'અગાઉની ખરીદી' : 'Earlier Purchase'}</span>
            <span class="section-count-tag">${lang === 'gu' ? `${previousItems.length} આઇટમ્સ` : `${previousItems.length} ${previousItems.length === 1 ? 'Item' : 'Items'}`}</span>
          </div>
          ${renderSectionTable(previousItems)}
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 5px 10px; border-top: 1.5px solid #cbd5e1; background: #f8fafc; font-size: 10.5px; font-weight: 800;">
            <span style="color: #334155;">${lang === 'gu' ? 'અગાઉની ખરીદી કુલ:' : 'Earlier Purchase Total:'}</span>
            <span style="color: ${options?.colorTheme ? '#1d4ed8' : '#000000'}; font-weight: 900;">₹${formatBillAmt(prevSubtotal)}</span>
          </div>
        </div>
      `;

      return `<div class="purchase-sections-wrap ${!isDoubleColumn ? 'single-col-wrap' : ''}">${currentSectionHtml}${prevSectionHtml}</div>`;
    })()}

    <!-- Summary & Payment Calculation -->
    <div class="summary-section">
      <div class="summary-notes">
        <p style="font-weight: 800; color: #000000; margin-bottom: 3px; display: flex; align-items: center; gap: 5px;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display: inline-block; vertical-align: -2px; flex-shrink: 0;">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
            <polyline points="10 9 9 9 8 9"></polyline>
          </svg>
          <span>${tDoc.notesTitle}</span>
        </p>
        <p>${tDoc.noteText}</p>
        <p style="margin-top: 6px; font-size: 10px; font-weight: 700; color: #111827; line-height: 1.5;">
          * ${lang === 'gu'
      ? '<span class="mrp-pill">₹ X</span> એટલે પ્રતિ નંગ MRP.'
      : '<span class="mrp-pill">₹ X</span> means MRP per piece.'}
        </p>
        ${customRemark ? `
        <div style="margin-top: 7px; padding: 6px 9px; background: ${options?.colorTheme ? '#fffbeb' : '#f8fafc'}; border: 1px solid ${options?.colorTheme ? '#fde68a' : '#cbd5e1'}; border-left: 3.5px solid ${options?.colorTheme ? '#d97706' : '#0f172a'}; border-radius: 6px; color: #0f172a; font-size: 10.5px; line-height: 1.45; word-break: break-word;">
          <div style="display: flex; align-items: flex-start; gap: 6px;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${options?.colorTheme ? '#b45309' : '#0f172a'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="margin-top: 1px; flex-shrink: 0;">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
            </svg>
            <div>
              <span style="font-weight: 800; color: ${options?.colorTheme ? '#92400e' : '#0f172a'};">${lang === 'gu' ? 'નોંધ:' : 'Note:'}</span>
              <span style="font-weight: 600; color: #1e293b; margin-left: 3px;">${customRemark}</span>
            </div>
          </div>
        </div>
        ` : ''}
      </div>

      <table class="summary-table">
        ${(() => {
          const isColor = Boolean(options?.colorTheme);
          const curBillAmtColor = isColor ? '#1d4ed8' : '#000000';

          const prevAmtColor = isColor
            ? data.previousBalance > 0
              ? '#dc2626'
              : data.previousBalance < 0
                ? '#15803d'
                : '#000000'
            : '#000000';

          const totalPayable = data.currentBillAmount + data.previousBalance;
          const totalPayableStr =
            totalPayable < 0
              ? `- ₹${formatBillAmt(Math.abs(totalPayable))} ${lang === 'gu' ? 'જમા' : 'Credit'}`
              : `₹${formatBillAmt(totalPayable)}`;
          const totalAmtColor = isColor
            ? totalPayable > 0
              ? '#dc2626'
              : '#15803d'
            : '#000000';

          const payAmtColor = isColor ? '#15803d' : '#000000';

          const finalAmtColor = isColor
            ? data.finalBalance > 0
              ? '#dc2626'
              : '#15803d'
            : '#000000';

          if (isEstimate) {
            return `
        <tr class="summary-row-border">
          <td style="color: #444444;">${lang === 'gu' ? 'કુલ માલની સંખ્યા:' : 'Total Item Lines:'}</td>
          <td style="text-align: right; font-weight: 800;">${data.items.length}</td>
        </tr>
        <tr class="final-balance-row">
          <td class="final-lbl-cell">${lang === 'gu' ? 'આશરે અંદાજિત કિંમત:' : 'Estimated Costing:'}</td>
          <td class="final-amt-cell">₹${formatBillAmt(data.currentBillAmount)}</td>
        </tr>`;
          }

          return `
        ${hasPreviousSection ? `
        ${currentItems.length > 0 ? `
        <tr class="summary-row-border">
          <td style="color: #444444;">${lang === 'gu' ? 'ચાલુ ખરીદી:' : 'Current Purchase:'}</td>
          <td style="text-align: right; font-weight: 800; color: ${curBillAmtColor};">₹${formatBillAmt(currentSubtotal)}</td>
        </tr>
        ` : ''}
        <tr class="summary-row-border">
          <td style="color: #444444;">${lang === 'gu' ? 'અગાઉની ખરીદી:' : 'Earlier Purchase:'}</td>
          <td style="text-align: right; font-weight: 800; color: ${curBillAmtColor};">₹${formatBillAmt(prevSubtotal)}</td>
        </tr>
        ` : `
        <tr class="summary-row-border">
          <td style="color: #444444;">${tDoc.currentBill}</td>
          <td style="text-align: right; font-weight: 900; color: ${curBillAmtColor};">₹${formatBillAmt(data.currentBillAmount)}</td>
        </tr>
        `}
        <tr class="summary-row-border">
          <td style="color: #444444;">${prevBalLabel}</td>
          <td style="text-align: right; font-weight: 900; color: ${prevAmtColor};">${prevBalText}</td>
        </tr>
        <tr class="summary-row-border" style="font-weight: 800;">
          <td>${lang === 'gu' ? 'કુલ ચૂકવવાપાત્ર રકમ:' : 'Total Payable Amount:'}</td>
          <td style="text-align: right; font-weight: 900; color: ${totalAmtColor};">${totalPayableStr}</td>
        </tr>
        <tr class="summary-row-border">
          <td style="color: #444444;">${tDoc.paymentReceived}</td>
          <td style="text-align: right; font-weight: 900; color: ${payAmtColor};">- ₹${formatBillAmt(data.paymentReceived)}</td>
        </tr>
        <tr class="final-balance-row">
          <td class="final-lbl-cell">${finalBalLabel}</td>
          <td class="final-amt-cell" style="color: ${finalAmtColor};">
            ${finalBalText}
            ${settledAtFormatted ? `<div style="font-size: 8.5px; font-weight: 700; color: #166534; margin-top: 1.5px;">${lang === 'gu' ? 'ચૂકવેલ: ' : 'Settled: '}${settledAtFormatted}</div>` : ''}
          </td>
        </tr>`;
        })()}
      </table>
    </div>

    <!-- Footer Bar -->
    <div class="footer-bar">
      <span>${tDoc.footerLeft}</span>
      <span>${tDoc.footerRight}</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Triggers standard browser print / Save as PDF dialog cleanly via hidden iframe.
 */
export function directPrintInvoice(data: InvoiceData) {
  if (typeof window === 'undefined') return;

  const html = generateInvoiceHtml(data);
  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;left:0;top:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none;z-index:-9999;'
  );
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    window.print();
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Print trigger error:', e);
      window.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 3000);
    }
  }, 300);
}

/**
 * Generates and downloads the PDF file using standard browser PDF printing or HTML Blob.
 * Filename format: CustomerName_MobileNumber_YYYY-MM-DD_HH-mm-ss.pdf
 */
export function downloadInvoicePdf(data: InvoiceData): string | null {
  if (typeof window === 'undefined') return null;

  const copiedPhone = copyPhoneToClipboardSync(data.customerPhone);

  const resolvedName =
    data.language === 'gu' && data.customerNameGu?.trim()
      ? data.customerNameGu.trim()
      : (data.customerName || 'Customer');

  const filename = formatPdfFilename(
    resolvedName,
    data.customerPhone,
    data.billDate ? new Date(data.billDate) : new Date(),
    Boolean(data.isEstimate),
    data.shop?.billPrefix
  );

  const titleNoExt = filename.replace(/\.pdf$/i, '');
  const originalTitle = document.title;
  document.title = titleNoExt;

  directPrintInvoice(data);

  const restoreTitle = () => {
    document.title = originalTitle;
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('afterprint', restoreTitle, { once: true });
    setTimeout(restoreTitle, 30000);
  }

  return copiedPhone;
}

/**
 * Renders the exact same invoice HTML into a single high-resolution PNG image (no page breaks)
 * and triggers an immediate file download for easy WhatsApp sharing.
/**
 * Renders invoice HTML into a PNG Blob + filename using an isolated off-screen iframe.
 */
async function renderInvoicePngBlob(data: InvoiceData): Promise<{ blob: Blob; filename: string }> {
  const resolvedName =
    data.language === 'gu' && data.customerNameGu?.trim()
      ? data.customerNameGu.trim()
      : (data.customerName || 'Customer');

  const pdfName = formatPdfFilename(
    resolvedName,
    data.customerPhone,
    data.billDate ? new Date(data.billDate) : new Date(),
    Boolean(data.isEstimate),
    data.shop?.billPrefix
  );
  const pngFilename = `${pdfName.replace(/\.pdf$/i, '')}.png`;

  const html = generateInvoiceHtml(data, { colorTheme: true });
  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;left:-10000px;top:0;width:900px;height:10000px;border:0;opacity:0;pointer-events:none;z-index:-9999;background:#ffffff;'
  );
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentWindow?.document;
    if (!iframeDoc) throw new Error('Unable to initialize image renderer.');

    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    // Wrap .invoice-container in a clean padded wrapper so all 4 outer borders are captured without clipping
    iframeDoc.body.style.margin = '0';
    iframeDoc.body.style.padding = '0';
    iframeDoc.body.style.background = '#ffffff';

    const containerEl = iframeDoc.querySelector('.invoice-container') as HTMLElement | null;
    let captureTarget: HTMLElement = iframeDoc.body;

    if (containerEl) {
      const wrapper = iframeDoc.createElement('div');
      wrapper.style.padding = '16px';
      wrapper.style.background = '#ffffff';
      wrapper.style.width = '832px';
      wrapper.style.boxSizing = 'border-box';
      containerEl.parentNode?.insertBefore(wrapper, containerEl);
      wrapper.appendChild(containerEl);

      containerEl.style.margin = '0';
      containerEl.style.width = '100%';
      containerEl.style.maxWidth = 'none';
      containerEl.style.boxSizing = 'border-box';
      captureTarget = wrapper;
    }

    try {
      await (iframeDoc as any).fonts?.ready;
    } catch { }
    await new Promise((r) => setTimeout(r, 250));

    const rect = captureTarget.getBoundingClientRect();
    const width = Math.max(832, Math.ceil(rect.width), captureTarget.scrollWidth);
    const height = Math.max(Math.ceil(rect.height), captureTarget.scrollHeight);

    const { toBlob } = await import('html-to-image');
    let blob: Blob | null = null;
    try {
      blob = await toBlob(captureTarget, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        width,
        height,
        cacheBust: true,
      });
    } catch {
      blob = await toBlob(captureTarget, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        width,
        height,
        skipFonts: true,
      });
    }

    if (!blob) throw new Error('Failed to render invoice PNG.');
    return { blob, filename: pngFilename };
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const pngBlobCache = new Map<string, Promise<{ blob: Blob; file: File; filename: string }>>();

function getPngCacheKey(data: InvoiceData): string {
  return `${data.billNumber}::${data.language || 'en'}::${data.layoutMode || 'auto'}::${data.items?.length || 0}::${data.finalBalance}`;
}

function getOrCreateInvoicePng(data: InvoiceData): Promise<{ blob: Blob; file: File; filename: string }> {
  const key = getPngCacheKey(data);
  const existing = pngBlobCache.get(key);
  if (existing) return existing;

  const promise = renderInvoicePngBlob(data)
    .then(({ blob, filename }) => ({
      blob,
      file: new File([blob], filename, { type: 'image/png' }),
      filename,
    }))
    .catch((err) => {
      pngBlobCache.delete(key);
      throw err;
    });

  if (pngBlobCache.size >= 10) {
    const firstKey = pngBlobCache.keys().next().value;
    if (firstKey) pngBlobCache.delete(firstKey);
  }
  pngBlobCache.set(key, promise);
  return promise;
}

/**
 * Pre-renders the invoice PNG in the background when a download/share popup opens,
 * so clicking "Share WhatsApp" on mobile invokes navigator.share() in 0ms without losing the tap gesture.
 */
export function prewarmInvoiceImage(data: InvoiceData): void {
  if (typeof window === 'undefined') return;
  void getOrCreateInvoicePng(data).catch(() => { });
}

export function copyPhoneToClipboardSync(rawPhone?: string | null): string | null {
  const cleanPhone = (rawPhone || '').replace(/\D/g, '').slice(-10);
  if (!cleanPhone || typeof window === 'undefined') return null;

  let copied = false;

  // 1. Synchronous textarea + execCommand('copy') works immediately on click (even on http:// LAN IPs)
  try {
    const textarea = document.createElement('textarea');
    textarea.value = cleanPhone;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, cleanPhone.length);
    copied = document.execCommand('copy');
    document.body.removeChild(textarea);
  } catch {
    copied = false;
  }

  // 2. Also fire modern async Clipboard API when available (HTTPS / localhost)
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    void navigator.clipboard.writeText(cleanPhone).catch(() => { });
    copied = true;
  }

  return copied ? cleanPhone : null;
}

let isDownloadingInvoiceImage = false;

/**
 * Generates a single high-resolution PNG image of the invoice, downloads it,
 * and copies the customer's phone number synchronously on click.
 */
export async function downloadInvoiceImage(data: InvoiceData): Promise<string | null> {
  if (typeof window === 'undefined' || isDownloadingInvoiceImage) return null;

  isDownloadingInvoiceImage = true;
  try {
    const copiedPhone = copyPhoneToClipboardSync(data.customerPhone);
    const { blob, filename } = await getOrCreateInvoicePng(data);
    triggerBlobDownload(blob, filename);
    return copiedPhone;
  } finally {
    isDownloadingInvoiceImage = false;
  }
}

/**
 * Shares the bill PNG image directly:
 * 1. Mobile (Android/iOS HTTPS): opens native OS Share Sheet (`navigator.share`) with PNG attached.
 * 2. Mobile without HTTPS (e.g. local http://192.168.x.x): downloads PNG directly without redirecting to empty WhatsApp.
 * 3. Desktop fallback: copies PNG to clipboard (`ClipboardItem`) + opens `wa.me/91<phone>` so owner just presses Ctrl+V.
 */
export async function shareInvoiceImageOnWhatsApp(
  data: InvoiceData
): Promise<'shared' | 'clipboard_wa' | 'downloaded_wa' | 'downloaded'> {
  if (typeof window === 'undefined') return 'downloaded';

  const { blob, file: pngFile, filename } = await getOrCreateInvoicePng(data);

  // 1. Mobile Native Share Sheet (Android / iOS)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [pngFile] })
  ) {
    try {
      await navigator.share({
        files: [pngFile],
        title: filename.replace(/\.png$/i, ''),
        text:
          data.language === 'gu'
            ? `${(data.shop?.shopNameGu || data.shop?.shopNameEn || DEFAULT_SHOP_SETTINGS.shopNameGu)} તરફથી આપનું બિલ.`
            : `Here is your bill from ${(data.shop?.shopNameEn || DEFAULT_SHOP_SETTINGS.shopNameEn)}.`,
      });
      return 'shared';
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // 2. Mobile without navigator.share (e.g. plain HTTP local IP): download PNG directly
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    triggerBlobDownload(blob, filename);
    return 'downloaded';
  }

  // 3. Desktop Fallback: Copy PNG to clipboard + open customer's WhatsApp chat
  const digits = (data.customerPhone || '').replace(/\D/g, '').slice(-10);
  const waPhone = digits.length === 10 ? `91${digits}` : digits;

  let copiedToClipboard = false;
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      window.focus();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copiedToClipboard = true;
    } catch {
      copiedToClipboard = false;
    }
  }

  if (!copiedToClipboard) {
    triggerBlobDownload(blob, filename);
  }

  if (waPhone) {
    window.open(`https://wa.me/${waPhone}`, '_blank', 'noopener,noreferrer');
    return copiedToClipboard ? 'clipboard_wa' : 'downloaded_wa';
  }

  return copiedToClipboard ? 'clipboard_wa' : 'downloaded';
}
