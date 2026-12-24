'use client';

import {
  type InvoiceData,
  type InvoiceItemData,
  formatProductForLanguage,
  formatVariantForLanguage,
  extractBaseVariantName,
  extractMrpNumber,
} from './invoicePdfGenerator';
import { ensureEnglishDigits, toEnglishDigits } from './utils';

const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard Thermal BLE Printer
  '0000ff00-0000-1000-8000-00805f9b34fb', // Common Chinese 58mm/80mm BLE
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip ISSC BLE Serial
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Star / Rugtek / POS BLE
  '0000ae30-0000-1000-8000-00805f9b34fb', // Gprinter / Xprinter BLE
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / Generic UART BLE
];

let cachedBleDevice: any = null;
let cachedWriteChar: any = null;

function formatBillDate(dateVal: string | Date): string {
  try {
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return ensureEnglishDigits(
      d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    );
  } catch {
    return String(dateVal);
  }
}

function padRight(text: string, width: number): string {
  const s = text.slice(0, width);
  return s + ' '.repeat(Math.max(0, width - s.length));
}

function padLeft(text: string, width: number): string {
  const s = text.slice(0, width);
  return ' '.repeat(Math.max(0, width - s.length)) + s;
}

function twoColLine(left: string, right: string, lineChars: number): string {
  const maxLeft = Math.max(8, lineChars - right.length - 1);
  const trimmedLeft = left.slice(0, maxLeft);
  const gap = Math.max(1, lineChars - trimmedLeft.length - right.length);
  return `${trimmedLeft}${' '.repeat(gap)}${right}`;
}

function fmtAmt(n: number): string {
  return Number(n || 0).toFixed(2);
}

/**
 * Formats bill numbers as KSA_<EnglishName>_<ddmmyyyy>_<hhmmss> (English)
 * or KSA_<GujaratiName>_<ddmmyyyy>_<hhmmss> (Gujarati) across all thermal receipts.
 */
function formatThermalBillNumber(invoice: InvoiceData, lang: 'en' | 'gu'): string {
  const clean = ensureEnglishDigits(String(invoice.billNumber || ''))
    .replace(/^#/, '')
    .trim();

  const rawCustName =
    lang === 'gu' && invoice.customerNameGu?.trim()
      ? invoice.customerNameGu.trim()
      : invoice.customerName || '';
  const sanitizedCust = rawCustName
    .replace(/[^\w\u0A80-\u0AFF]/g, '')
    .replace(/\s+/g, '');

  const rawPrefix = (invoice.shop?.billPrefix || 'BILL').replace(/[^A-Za-z0-9_-]/g, '') || 'BILL';
  const autoMatch = clean.match(/^(?:Kuber_Bill|KSA|BILL|[A-Z0-9_-]+)_(.+?)_(\d{8})_(\d{4,6})(?:_\d+)?$/i);
  if (autoMatch) {
    const [, existingCust, ddmmyyyy, hhmmss] = autoMatch;
    const custPart = sanitizedCust || existingCust;
    return `${rawPrefix}_${custPart}_${ddmmyyyy}_${hhmmss}`;
  }

  return clean;
}

function fmtShortNum(n: number): string {
  const val = Number(n || 0);
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

function getReceiptCounts(invoice: InvoiceData): { totalItems: number; totalQty: number } {
  const items = invoice.items || [];
  const totalQty = items.reduce(
    (sum, item) => sum + (item.isUnavailable ? 0 : Number(item.quantity || 0)),
    0
  );
  return { totalItems: items.length, totalQty };
}

function extractThermalPcsTag(
  pcsVal: string | number | null | undefined,
  rawVariant: string,
  lang: 'en' | 'gu'
): string {
  const unitLabel = lang === 'gu' ? 'નંગ' : 'Pcs';
  if (pcsVal !== undefined && pcsVal !== null && String(pcsVal).trim() !== '') {
    const clean = ensureEnglishDigits(String(pcsVal)).trim();
    if (/[a-zA-Z\u0A80-\u0AFF]/.test(clean)) return clean;
    return `${clean} ${unitLabel}`;
  }
  const match = rawVariant.match(/(\d+)\s*(pcs?|pieces?|bottles?|નંગ|બોટલ)/i);
  if (match) {
    return `${ensureEnglishDigits(match[1])} ${unitLabel}`;
  }
  return '';
}

/**
 * Formats an item's display name cleanly without nested parentheses and extracts Pcs & MRP.
 */
function formatThermalItemDisplay(
  item: InvoiceItemData,
  lang: 'en' | 'gu'
): { pName: string; title: string; mrpNum: string; bracketLine: string } {
  const pName = formatProductForLanguage(
    item.rawProductName || item.productName,
    lang,
    item.productNameGu
  );
  const rawVar = item.rawVariantName || item.variantName || '';
  const baseVar = extractBaseVariantName(rawVar);
  const vName = baseVar
    ? formatVariantForLanguage(baseVar, null, lang, item.variantNameGu)
    : '';
  const pcsTag = extractThermalPcsTag(item.pcs, rawVar, lang);
  const mrpNum = extractMrpNumber(item.mrp, rawVar);

  const normalizedV = vName.toLowerCase().replace(/\s+/g, '');
  const normalizedPcs = pcsTag.toLowerCase().replace(/\s+/g, '');
  const uniquePcs = pcsTag && !normalizedV.includes(normalizedPcs) ? pcsTag : '';

  const title = vName ? `${pName} (${vName})` : pName;
  const bracketParts = [vName, uniquePcs, mrpNum ? `₹${mrpNum}` : ''].filter(Boolean);
  const bracketLine = bracketParts.length > 0 ? `(${bracketParts.join(', ')})` : '';
  return { pName, title, mrpNum, bracketLine };
}

function calcThermalSectionTotal(list: InvoiceItemData[]): number {
  return list.reduce(
    (sum, item) =>
      sum + (item.isUnavailable && !item.includeUnavailablePrice ? 0 : Number(item.totalPrice || 0)),
    0
  );
}

function sanitizeAscii(s: string | null | undefined): string {
  if (!s) return '';
  return toEnglishDigits(String(s))
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds raw ASCII ESC/POS bytes for English 58mm (32 cols) or 80mm (48 cols) printers
 * with 4 columns: NAME | QTY | RATE | AMT.
 */
export function buildEscPosReceiptBytes(
  invoice: InvoiceData,
  paperWidthMm: 58 | 80 = 58
): Uint8Array {
  const cols = paperWidthMm === 80 ? 48 : 32;
  const divider = '-'.repeat(cols);
  const doubleDivider = '='.repeat(cols);

  const bytes: number[] = [];
  const encoder = new TextEncoder();

  const pushRaw = (...vals: number[]) => bytes.push(...vals);
  const pushLine = (line = '') => {
    const encoded = encoder.encode(`${line}\n`);
    for (const b of encoded) bytes.push(b);
  };

  // Initialize printer (ESC @)
  pushRaw(0x1b, 0x40);

  const shopNameEn = (invoice.shop?.shopNameEn || 'General Shop').toUpperCase();
  const ownerEn = invoice.shop?.ownerNameEn || '';
  const phoneStr = invoice.shop?.phone || '';
  const locEn = [invoice.shop?.city, invoice.shop?.state].filter(Boolean).join(', ') || invoice.shop?.addressEn || '';

  // Center + Double size header
  pushRaw(0x1b, 0x61, 0x01);
  pushRaw(0x1d, 0x21, 0x11);
  pushLine(sanitizeAscii(shopNameEn));
  pushRaw(0x1d, 0x21, 0x00);
  if (ownerEn) pushLine(`Owner: ${sanitizeAscii(ownerEn)}`);
  if (phoneStr) pushLine(`Mobile: ${sanitizeAscii(phoneStr)}`);
  if (locEn) pushLine(sanitizeAscii(locEn));

  if (invoice.gstSettings?.showOurGst && invoice.gstSettings?.ourGstNumber) {
    pushLine(`GSTIN: ${sanitizeAscii(invoice.gstSettings.ourGstNumber)}`);
  }

  pushLine(doubleDivider);

  // Left align bill metadata
  pushRaw(0x1b, 0x61, 0x00);
  const cleanBillNo = sanitizeAscii(formatThermalBillNumber(invoice, 'en'));
  if (`Bill#: ${cleanBillNo}`.length <= cols) {
    pushLine(`Bill#: ${cleanBillNo}`);
  } else {
    pushLine('Bill#:');
    for (let i = 0; i < cleanBillNo.length; i += cols - 1) {
      pushLine(` ${cleanBillNo.slice(i, i + cols - 1)}`);
    }
  }
  pushLine(`Date : ${formatBillDate(invoice.billDate)}`);
  pushLine(`Cust : ${sanitizeAscii(invoice.customerName)}`);
  if (invoice.customerPhone) {
    pushLine(`Phone: ${sanitizeAscii(invoice.customerPhone)}`);
  }
  if (invoice.customerGstNumber) {
    pushLine(`GSTIN: ${sanitizeAscii(invoice.customerGstNumber)}`);
  }

  pushLine(divider);

  // 4-Column header: NAME | QTY | RATE | AMT
  const qtyCol = paperWidthMm === 80 ? 6 : 4;
  const rateCol = paperWidthMm === 80 ? 9 : 6;
  const amtCol = paperWidthMm === 80 ? 10 : 8;
  const nameCol = cols - qtyCol - rateCol - amtCol;

  pushRaw(0x1b, 0x45, 0x01);
  pushLine(
    `${padRight('NAME', nameCol)}${padLeft('QTY', qtyCol)}${padLeft('RATE', rateCol)}${padLeft('AMT', amtCol)}`
  );
  pushRaw(0x1b, 0x45, 0x00);
  pushLine(divider);

  const allItems = invoice.items || [];
  const currentItems = allItems.filter((it) => !it.isPreviousPurchase);
  const previousItems = allItems.filter((it) => Boolean(it.isPreviousPurchase));

  const pushEscPosItem = (item: InvoiceItemData) => {
    const { pName, bracketLine } = formatThermalItemDisplay(item, 'en');
    const qtyStr = item.isUnavailable ? 'N/A' : String(item.quantity);
    const rateStr = item.isUnavailable ? '-' : fmtShortNum(item.unitPrice);
    const amtStr =
      item.isUnavailable && !item.includeUnavailablePrice
        ? '0'
        : fmtShortNum(item.totalPrice);

    const cleanName = sanitizeAscii(pName) || 'Item';
    const firstChunk = cleanName.slice(0, Math.max(4, nameCol - 1));
    pushLine(
      `${padRight(firstChunk, nameCol)}${padLeft(qtyStr, qtyCol)}${padLeft(rateStr, rateCol)}${padLeft(amtStr, amtCol)}`
    );
    if (cleanName.length > nameCol - 1) {
      let rest = cleanName.slice(nameCol - 1).trim();
      while (rest.length > 0) {
        pushLine(` ${rest.slice(0, cols - 1)}`);
        rest = rest.slice(cols - 1).trim();
      }
    }
    if (bracketLine) {
      let bRest = sanitizeAscii(bracketLine);
      while (bRest.length > 0) {
        pushLine(bRest.slice(0, cols));
        bRest = bRest.slice(cols).trim();
      }
    }
  };

  for (const item of currentItems) {
    pushEscPosItem(item);
  }

  if (previousItems.length > 0) {
    const currentSecTotal = calcThermalSectionTotal(currentItems);
    const previousSecTotal = calcThermalSectionTotal(previousItems);
    pushLine(divider);
    pushRaw(0x1b, 0x45, 0x01);
    pushLine(twoColLine('Current Items Total:', `Rs.${fmtAmt(currentSecTotal)}`, cols));
    pushRaw(0x1b, 0x45, 0x00);
    pushLine(divider);
    pushRaw(0x1b, 0x45, 0x01);
    pushLine('PREVIOUS SLIP ITEMS');
    pushRaw(0x1b, 0x45, 0x00);
    pushLine(divider);
    for (const item of previousItems) {
      pushEscPosItem(item);
    }
    pushLine(divider);
    pushRaw(0x1b, 0x45, 0x01);
    pushLine(twoColLine('Slip Items Total:', `Rs.${fmtAmt(previousSecTotal)}`, cols));
    pushRaw(0x1b, 0x45, 0x00);
  }

  pushLine(divider);

  const { totalItems, totalQty } = getReceiptCounts(invoice);
  pushRaw(0x1b, 0x45, 0x01);
  pushLine(twoColLine(`Items: ${totalItems}`, `Total Qty: ${fmtShortNum(totalQty)}`, cols));
  pushRaw(0x1b, 0x45, 0x00);
  pushLine(twoColLine('Current Bill:', `Rs.${fmtAmt(invoice.currentBillAmount)}`, cols));

  if (invoice.previousBalance !== 0) {
    const prevLabel = invoice.previousBalance > 0 ? 'Previous Due:' : 'Previous Credit:';
    pushLine(twoColLine(prevLabel, `Rs.${fmtAmt(Math.abs(invoice.previousBalance))}`, cols));
  }

  if (invoice.paymentReceived > 0) {
    pushLine(
      twoColLine(
        `Paid (${sanitizeAscii(invoice.paymentMethod || 'CASH')}):`,
        `Rs.${fmtAmt(invoice.paymentReceived)}`,
        cols
      )
    );
  }

  pushLine(doubleDivider);
  pushRaw(0x1b, 0x45, 0x01);
  const finalLabel =
    invoice.finalBalance > 0
      ? 'FINAL DUE:'
      : invoice.finalBalance < 0
        ? 'FINAL CREDIT:'
        : 'SETTLED:';
  pushLine(twoColLine(finalLabel, `Rs.${fmtAmt(Math.abs(invoice.finalBalance))}`, cols));
  pushRaw(0x1b, 0x45, 0x00);
  const settledDateVal =
    invoice.settledAt ||
    (invoice.currentBillAmount > 0 && invoice.paymentReceived >= invoice.currentBillAmount
      ? invoice.billDate
      : null);
  if (settledDateVal) {
    pushLine(twoColLine('Settled On:', formatBillDate(settledDateVal), cols));
  }
  pushLine(doubleDivider);

  if (invoice.notes) {
    pushLine(`Note: ${sanitizeAscii(invoice.notes)}`);
    pushLine(divider);
  }

  pushRaw(0x1b, 0x61, 0x01);
  pushLine('Thank You for Your Business!');
  pushLine('');
  pushLine('');
  pushLine('');

  pushRaw(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Renders the receipt onto an offscreen canvas (supports Gujarati Unicode cleanly)
 * and converts it to ESC/POS GS v 0 monochrome raster bitmap bytes.
 */
export function buildEscPosRasterBitmapBytes(
  invoice: InvoiceData,
  paperWidthMm: 58 | 80 = 58
): Uint8Array | null {
  if (typeof document === 'undefined') return null;

  const widthPx = paperWidthMm === 80 ? 576 : 384; // multiple of 8
  const padX = 8;
  const contentW = widthPx - padX * 2;
  const isGu = invoice.language === 'gu';
  const fontFamily = '"Noto Sans Gujarati", "Nirmala UI", sans-serif';

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = 3600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  let y = 10;

  const drawCenter = (text: string, size: number, bold = false) => {
    ctx.font = `${bold ? '800' : '600'} ${size}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(text, widthPx / 2, y);
    y += Math.round(size * 1.35);
  };

  const drawPair = (left: string, right: string, size: number, bold = false) => {
    ctx.font = `${bold ? '800' : '600'} ${size}px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText(left, padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(right, widthPx - padX, y);
    y += Math.round(size * 1.35);
  };

  const drawDashedLine = (thick = false) => {
    y += 4;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = thick ? 2.5 : 1.5;
    ctx.setLineDash(thick ? [] : [5, 4]);
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(widthPx - padX, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 8;
  };

  const shopNameEn = (invoice.shop?.shopNameEn || 'General Shop').toUpperCase();
  const shopNameGu = invoice.shop?.shopNameGu || shopNameEn;
  const ownerEn = invoice.shop?.ownerNameEn || '';
  const ownerGu = invoice.shop?.ownerNameGu || ownerEn;
  const phoneStr = invoice.shop?.phone || '';
  const locEn = [invoice.shop?.city, invoice.shop?.state].filter(Boolean).join(', ') || invoice.shop?.addressEn || '';
  const locGu = invoice.shop?.addressGu || locEn;

  // Header
  drawCenter(isGu ? shopNameGu : shopNameEn, 26, true);
  if (isGu ? ownerGu : ownerEn) {
    drawCenter(
      isGu ? `માલિક: ${ownerGu}` : `Owner: ${ownerEn}`,
      12,
      true
    );
  }
  if (phoneStr) {
    drawCenter(
      isGu ? `મોબાઇલ: ${phoneStr}` : `Mobile: ${phoneStr}`,
      12,
      true
    );
  }
  if (isGu ? locGu : locEn) {
    drawCenter(isGu ? locGu : locEn, 12, false);
  }
  if (invoice.gstSettings?.showOurGst && invoice.gstSettings?.ourGstNumber) {
    drawCenter(`GSTIN: ${invoice.gstSettings.ourGstNumber}`, 14, false);
  }
  drawDashedLine(true);

  // Metadata
  const cleanBillNo = formatThermalBillNumber(invoice, isGu ? 'gu' : 'en');
  const custName =
    isGu && invoice.customerNameGu ? invoice.customerNameGu : invoice.customerName;

  const billLabel = isGu ? 'બિલ નં:' : 'Bill#:';
  ctx.font = `800 14px ${fontFamily}`;
  const labelW = ctx.measureText(billLabel).width;
  const valW = ctx.measureText(cleanBillNo).width;
  if (labelW + valW + 12 <= contentW) {
    drawPair(billLabel, cleanBillNo, 14, true);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(billLabel, padX, y);
    y += 18;
    ctx.font = `700 13px ${fontFamily}`;
    let remaining = cleanBillNo;
    while (remaining.length > 0) {
      let take = remaining.length;
      while (take > 1 && ctx.measureText(remaining.slice(0, take)).width > contentW) {
        take--;
      }
      ctx.fillText(remaining.slice(0, take), padX, y);
      y += 17;
      remaining = remaining.slice(take);
    }
  }
  drawPair(isGu ? 'તારીખ:' : 'Date:', formatBillDate(invoice.billDate), 14, false);
  drawPair(isGu ? 'ગ્રાહક:' : 'Cust:', custName, 15, true);
  if (invoice.customerPhone) {
    drawPair(isGu ? 'ફોન:' : 'Phone:', ensureEnglishDigits(invoice.customerPhone), 14, false);
  }
  drawDashedLine(false);

  // 4-Column Table Header: Name | Qty | Rate | Amt
  const qtyW = isGu ? 52 : 44;
  const rateW = 68;
  const amtW = 76;
  const nameW = contentW - qtyW - rateW - amtW;

  const colQtyRight = padX + nameW + qtyW;
  const colRateRight = colQtyRight + rateW;
  const colAmtRight = widthPx - padX;

  ctx.font = `800 14px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText(isGu ? 'નામ' : 'NAME', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(isGu ? 'જથ્થો' : 'QTY', colQtyRight, y);
  ctx.fillText(isGu ? 'ભાવ' : 'RATE', colRateRight, y);
  ctx.fillText(isGu ? 'કુલ' : 'AMT', colAmtRight, y);
  y += 22;
  drawDashedLine(false);

  // Item Rows (Current Bill + Separate Previous Slip Section)
  const allCanvasItems = invoice.items || [];
  const currentCanvasItems = allCanvasItems.filter((it) => !it.isPreviousPurchase);
  const previousCanvasItems = allCanvasItems.filter((it) => Boolean(it.isPreviousPurchase));

  const drawCanvasItem = (item: InvoiceItemData) => {
    const { pName, bracketLine } = formatThermalItemDisplay(
      item,
      isGu ? 'gu' : 'en'
    );
    const qtyStr = item.isUnavailable ? 'N/A' : String(item.quantity);
    const rateStr = item.isUnavailable ? '-' : fmtShortNum(item.unitPrice);
    const amtStr =
      item.isUnavailable && !item.includeUnavailablePrice
        ? '0'
        : fmtShortNum(item.totalPrice);

    ctx.font = `700 15px ${fontFamily}`;
    const wrappedName = wrapCanvasText(ctx, pName, nameW - 6);

    ctx.textAlign = 'left';
    ctx.fillText(wrappedName[0], padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(qtyStr, colQtyRight, y);
    ctx.fillText(rateStr, colRateRight, y);
    ctx.fillText(amtStr, colAmtRight, y);
    y += 21;

    for (let li = 1; li < wrappedName.length; li++) {
      ctx.textAlign = 'left';
      ctx.fillText(wrappedName[li], padX, y);
      y += 20;
    }

    if (bracketLine) {
      ctx.font = `600 13px ${fontFamily}`;
      ctx.textAlign = 'left';
      for (const bLine of wrapCanvasText(ctx, bracketLine, nameW - 6)) {
        ctx.fillText(bLine, padX, y);
        y += 18;
      }
    }
    y += 3;
  };

  for (const item of currentCanvasItems) {
    drawCanvasItem(item);
  }

  if (previousCanvasItems.length > 0) {
    const currentSecTotal = calcThermalSectionTotal(currentCanvasItems);
    const previousSecTotal = calcThermalSectionTotal(previousCanvasItems);
    drawDashedLine(false);
    drawPair(
      isGu ? 'ચાલુ વસ્તુઓ કુલ:' : 'Current Items Total:',
      `₹${fmtAmt(currentSecTotal)}`,
      14,
      true
    );
    drawDashedLine(false);
    drawCenter(
      isGu ? 'અગાઉની ચિઠ્ઠીની વસ્તુઓ (Slip Items)' : 'PREVIOUS SLIP ITEMS',
      13,
      true
    );
    drawDashedLine(false);
    for (const item of previousCanvasItems) {
      drawCanvasItem(item);
    }
    drawDashedLine(false);
    drawPair(
      isGu ? 'ચિઠ્ઠીની વસ્તુઓ કુલ:' : 'Slip Items Total:',
      `₹${fmtAmt(previousSecTotal)}`,
      14,
      true
    );
  }

  drawDashedLine(false);

  // Totals
  const { totalItems, totalQty } = getReceiptCounts(invoice);
  drawPair(
    isGu ? `વસ્તુઓ: ${totalItems}` : `Items: ${totalItems}`,
    isGu ? `કુલ જથ્થો: ${fmtShortNum(totalQty)}` : `Total Qty: ${fmtShortNum(totalQty)}`,
    15,
    true
  );
  drawPair(
    isGu ? 'ચાલુ બિલ:' : 'Current Bill:',
    `₹${fmtAmt(invoice.currentBillAmount)}`,
    16,
    true
  );
  if (invoice.previousBalance !== 0) {
    drawPair(
      invoice.previousBalance > 0
        ? isGu
          ? 'અગાઉની બાકી:'
          : 'Previous Due:'
        : isGu
          ? 'અગાઉ જમા:'
          : 'Previous Credit:',
      `₹${fmtAmt(Math.abs(invoice.previousBalance))}`,
      15,
      false
    );
  }
  if (invoice.paymentReceived > 0) {
    drawPair(
      `${isGu ? 'મળેલ રકમ' : 'Paid'} (${invoice.paymentMethod || 'CASH'}):`,
      `₹${fmtAmt(invoice.paymentReceived)}`,
      15,
      false
    );
  }

  drawDashedLine(true);
  drawPair(
    invoice.finalBalance > 0
      ? isGu
        ? 'આખરી બાકી:'
        : 'FINAL DUE:'
      : invoice.finalBalance < 0
        ? isGu
          ? 'આખરી જમા:'
          : 'FINAL CREDIT:'
        : isGu
          ? '✓ સંપૂર્ણ ચૂકવેલ છે:'
          : '✓ FULLY PAID:',
    invoice.finalBalance === 0 ? '' : `₹${fmtAmt(Math.abs(invoice.finalBalance))}`,
    20,
    true
  );
  const settledDateVal =
    invoice.settledAt ||
    (invoice.currentBillAmount > 0 && invoice.paymentReceived >= invoice.currentBillAmount
      ? invoice.billDate
      : null);
  if (settledDateVal) {
    drawPair(isGu ? 'ચૂકવેલ સમય:' : 'Settled On:', formatBillDate(settledDateVal), 14, true);
  }
  drawDashedLine(true);

  if (invoice.notes) {
    ctx.font = `600 14px ${fontFamily}`;
    ctx.textAlign = 'left';
    for (const line of wrapCanvasText(
      ctx,
      `${isGu ? 'નોંધ:' : 'Note:'} ${invoice.notes}`,
      contentW
    )) {
      ctx.fillText(line, padX, y);
      y += 19;
    }
    drawDashedLine(false);
  }

  y += 4;
  drawCenter(isGu ? 'આભાર! ફરી પધારશો.' : 'Thank You for Your Business!', 15, true);
  const finalHeight = Math.min(canvas.height, y + 24);

  const imgData = ctx.getImageData(0, 0, widthPx, finalHeight).data;
  const widthBytes = widthPx / 8;

  const out: number[] = [];
  // ESC @
  out.push(0x1b, 0x40);
  // GS v 0 m xL xH yL yH
  out.push(
    0x1d,
    0x76,
    0x30,
    0x00,
    widthBytes & 0xff,
    (widthBytes >> 8) & 0xff,
    finalHeight & 0xff,
    (finalHeight >> 8) & 0xff
  );

  for (let row = 0; row < finalHeight; row++) {
    for (let bx = 0; bx < widthBytes; bx++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const px = bx * 8 + bit;
        const idx = (row * widthPx + px) * 4;
        const lum =
          0.299 * imgData[idx] +
          0.587 * imgData[idx + 1] +
          0.114 * imgData[idx + 2];
        if (lum < 165) {
          byteVal |= 1 << (7 - bit);
        }
      }
      out.push(byteVal);
    }
  }

  // Feed & partial cut
  out.push(0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00);
  return new Uint8Array(out);
}

/**
 * Connects to a Bluetooth BLE Thermal Printer via Web Bluetooth and prints receipt.
 * Uses raster bitmap for Gujarati (and clean ASCII ESC/POS for English).
 */
export async function printViaBluetoothThermal(
  invoice: InvoiceData,
  paperWidthMm: 58 | 80 = 58
): Promise<{ success: boolean; fallbackNeeded?: boolean; error?: string }> {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (!nav || !nav.bluetooth) {
    return {
      success: false,
      fallbackNeeded: true,
      error: 'Web Bluetooth is not supported in this browser. Opening 58mm thermal print view.',
    };
  }

  try {
    let writeChar = cachedWriteChar;

    if (!writeChar || !cachedBleDevice?.gatt?.connected) {
      const device =
        cachedBleDevice ||
        (await nav.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: BLE_PRINTER_SERVICES,
        }));

      cachedBleDevice = device;
      const server = await device.gatt.connect();
      const services = await server.getPrimaryServices();

      writeChar = null;
      for (const service of services) {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          if (ch.properties?.writeWithoutResponse || ch.properties?.write) {
            writeChar = ch;
            break;
          }
        }
        if (writeChar) break;
      }

      if (!writeChar) {
        return {
          success: false,
          fallbackNeeded: true,
          error: 'No writable print characteristic found on Bluetooth device. Opening thermal print view.',
        };
      }
      cachedWriteChar = writeChar;
    }

    const payload =
      invoice.language === 'gu'
        ? buildEscPosRasterBitmapBytes(invoice, paperWidthMm) ||
        buildEscPosReceiptBytes(invoice, paperWidthMm)
        : buildEscPosReceiptBytes(invoice, paperWidthMm);

    const chunkSize = 100;
    for (let offset = 0; offset < payload.length; offset += chunkSize) {
      const chunk = payload.slice(offset, offset + chunkSize);
      if (writeChar.properties?.writeWithoutResponse && writeChar.writeValueWithoutResponse) {
        await writeChar.writeValueWithoutResponse(chunk);
      } else {
        await writeChar.writeValue(chunk);
      }
      await new Promise((r) => setTimeout(r, 20));
    }

    return { success: true };
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (err?.name === 'NotFoundError' || msg.toLowerCase().includes('cancelled')) {
      return { success: false, error: 'Bluetooth printer selection cancelled.' };
    }
    cachedWriteChar = null;
    return {
      success: false,
      fallbackNeeded: true,
      error: msg || 'Bluetooth connection failed. Opening thermal print view.',
    };
  }
}

/**
 * Opens a dedicated 58mm or 80mm thermal receipt print window with 4 columns:
 * Name | Qty | Rate | Amt (in English or Gujarati).
 */
export function openThermalPrintWindow(
  invoice: InvoiceData,
  paperWidthMm: 58 | 80 = 58
): boolean {
  if (typeof window === 'undefined') return false;
  const printWin = window.open('', '_blank', 'width=420,height=720');
  if (!printWin) return false;

  const isGu = invoice.language === 'gu';
  const { totalItems, totalQty } = getReceiptCounts(invoice);
  const cleanBillNo = formatThermalBillNumber(invoice, isGu ? 'gu' : 'en');
  const custName =
    isGu && invoice.customerNameGu ? invoice.customerNameGu : invoice.customerName;
  const settledDateVal =
    invoice.settledAt ||
    (invoice.currentBillAmount > 0 && invoice.paymentReceived >= invoice.currentBillAmount
      ? invoice.billDate
      : null);

  const allHtmlItems = invoice.items || [];
  const currentHtmlItems = allHtmlItems.filter((it) => !it.isPreviousPurchase);
  const previousHtmlItems = allHtmlItems.filter((it) => Boolean(it.isPreviousPurchase));

  const renderHtmlItemRow = (item: InvoiceItemData) => {
    const { pName, bracketLine } = formatThermalItemDisplay(
      item,
      isGu ? 'gu' : 'en'
    );
    const qtyStr = item.isUnavailable ? 'N/A' : String(item.quantity);
    const rateStr = item.isUnavailable ? '-' : fmtShortNum(item.unitPrice);
    const amtStr =
      item.isUnavailable && !item.includeUnavailablePrice
        ? '0'
        : fmtShortNum(item.totalPrice);

    const nameCellHtml = `<div class="item-main-name">${escapeHtml(pName)}</div>${
      bracketLine
        ? `<div class="item-sub-bracket">${escapeHtml(bracketLine)}</div>`
        : ''
    }`;

    return `
      <tr class="item-tr">
        <td class="col-name">${nameCellHtml}</td>
        <td class="col-qty">${escapeHtml(qtyStr)}</td>
        <td class="col-rate">${escapeHtml(rateStr)}</td>
        <td class="col-amt">${escapeHtml(amtStr)}</td>
      </tr>
    `;
  };

  const currentSecTotal = calcThermalSectionTotal(currentHtmlItems);
  const previousSecTotal = calcThermalSectionTotal(previousHtmlItems);
  const currentItemsHtml = currentHtmlItems.map(renderHtmlItemRow).join('');
  const previousItemsHtml =
    previousHtmlItems.length > 0
      ? `
        <tr class="sec-total-row">
          <td colspan="2" class="sec-total-lbl">${isGu ? 'ચાલુ વસ્તુઓ કુલ:' : 'Current Items Total:'}</td>
          <td colspan="2" class="sec-total-val">₹${fmtAmt(currentSecTotal)}</td>
        </tr>
        <tr>
          <td colspan="4" class="slip-section-head">
            ${isGu ? 'અગાઉની ચિઠ્ઠીની વસ્તુઓ (Slip Items)' : 'PREVIOUS SLIP ITEMS'}
          </td>
        </tr>
        ${previousHtmlItems.map(renderHtmlItemRow).join('')}
        <tr class="sec-total-row">
          <td colspan="2" class="sec-total-lbl">${isGu ? 'ચિઠ્ઠીની વસ્તુઓ કુલ:' : 'Slip Items Total:'}</td>
          <td colspan="2" class="sec-total-val">₹${fmtAmt(previousSecTotal)}</td>
        </tr>
      `
      : '';
  const itemsHtml = `${currentItemsHtml}${previousItemsHtml}`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt #${escapeHtml(cleanBillNo)}</title>
  <style>
    @page { size: ${paperWidthMm}mm auto; margin: 2mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0 auto;
      padding: 4px 5px 14px;
      width: ${paperWidthMm}mm;
      max-width: 100%;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Noto Sans Gujarati", sans-serif;
      font-size: ${paperWidthMm === 80 ? '12px' : '11px'};
      line-height: 1.35;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .shop-title { font-size: ${paperWidthMm === 80 ? '18px' : '16px'}; font-weight: 900; letter-spacing: 0.4px; }
    .shop-sub { font-size: 9.5px; font-weight: 700; margin-top: 2px; line-height: 1.3; }
    .shop-addr { font-size: 9px; color: #222; margin-top: 2px; line-height: 1.3; }
    .muted { font-size: 10px; }
    .hr { border-top: 1px dashed #000; margin: 5px 0; }
    .hr-double { border-top: 2px solid #000; margin: 5px 0; }
    .meta-row { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 2px 6px; font-size: 10.5px; }
    .meta-val { word-break: break-all; text-align: right; max-width: 100%; }
    table.items-tbl { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10.5px; }
    table.items-tbl th {
      border-bottom: 1px dashed #000;
      padding: 3px 2px;
      font-weight: 800;
      text-transform: uppercase;
      font-size: 9.5px;
    }
    table.items-tbl td { padding: 3px 2px; border-bottom: 1px dotted #ccc; vertical-align: top; }
    .slip-section-head {
      text-align: center;
      font-weight: 800;
      font-size: 9.5px;
      text-transform: uppercase;
      padding: 5px 2px 3px !important;
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000 !important;
      background: #f3f3f3;
    }
    .sec-total-row td {
      font-weight: 800;
      font-size: 10.5px;
      padding: 4px 2px !important;
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000 !important;
    }
    .sec-total-lbl { text-align: left; }
    .sec-total-val { text-align: right; }
    .col-name { text-align: left; width: ${paperWidthMm === 80 ? '48%' : '40%'}; word-break: break-word; }
    .item-main-name { font-weight: 700; }
    .item-sub-bracket { font-size: 9.5px; color: #333; margin-top: 1px; }
    .col-qty { text-align: right; width: ${paperWidthMm === 80 ? '12%' : '16%'}; }
    .col-rate { text-align: right; width: ${paperWidthMm === 80 ? '18%' : '20%'}; }
    .col-amt { text-align: right; width: ${paperWidthMm === 80 ? '22%' : '24%'}; font-weight: 700; }
    .sum-row { display: flex; justify-content: space-between; padding: 1.5px 0; }
    .final-row { display: flex; justify-content: space-between; font-size: ${paperWidthMm === 80 ? '14px' : '12.5px'}; font-weight: 900; padding: 3px 0; }
    .no-print { margin-top: 10px; text-align: center; }
    .print-btn {
      padding: 6px 14px; font-size: 12px; font-weight: 700;
      background: #111; color: #fff; border: 0; border-radius: 6px; cursor: pointer;
    }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="center">
    <div class="shop-title">${escapeHtml(isGu ? (invoice.shop?.shopNameGu || invoice.shop?.shopNameEn || 'જનરલ શોપ') : (invoice.shop?.shopNameEn || 'GENERAL SHOP').toUpperCase())}</div>
    <div class="shop-sub">${[
      (isGu ? (invoice.shop?.ownerNameGu || invoice.shop?.ownerNameEn) : invoice.shop?.ownerNameEn)
        ? `${isGu ? 'માલિક' : 'Owner'}: ${escapeHtml((isGu ? (invoice.shop?.ownerNameGu || invoice.shop?.ownerNameEn) : invoice.shop?.ownerNameEn) || '')}`
        : '',
      invoice.shop?.phone
        ? `${isGu ? 'મોબાઇલ' : 'Mobile'}: ${escapeHtml(invoice.shop.phone)}`
        : '',
    ].filter(Boolean).join('<br/>')}</div>
    ${(isGu ? (invoice.shop?.addressGu || invoice.shop?.addressEn) : ([invoice.shop?.city, invoice.shop?.state].filter(Boolean).join(', ') || invoice.shop?.addressEn))
      ? `<div class="shop-addr">${escapeHtml((isGu ? (invoice.shop?.addressGu || invoice.shop?.addressEn) : ([invoice.shop?.city, invoice.shop?.state].filter(Boolean).join(', ') || invoice.shop?.addressEn)) || '')}</div>`
      : ''}
  </div>
  <div class="hr-double"></div>
  <div class="meta-row"><span class="bold">${isGu ? 'બિલ નં:' : 'Bill#:'}</span><span class="meta-val">${escapeHtml(cleanBillNo)}</span></div>
  <div class="meta-row"><span class="bold">${isGu ? 'તારીખ:' : 'Date:'}</span><span class="meta-val">${escapeHtml(formatBillDate(invoice.billDate))}</span></div>
  <div class="meta-row"><span class="bold">${isGu ? 'ગ્રાહક:' : 'Cust:'}</span><span class="meta-val">${escapeHtml(custName)}</span></div>
  ${invoice.customerPhone ? `<div class="meta-row"><span class="bold">${isGu ? 'ફોન:' : 'Phone:'}</span><span class="meta-val">${escapeHtml(ensureEnglishDigits(invoice.customerPhone))}</span></div>` : ''}
  <div class="hr"></div>
  <table class="items-tbl">
    <thead>
      <tr>
        <th class="col-name">${isGu ? 'નામ' : 'Name'}</th>
        <th class="col-qty">${isGu ? 'જથ્થો' : 'Qty'}</th>
        <th class="col-rate">${isGu ? 'ભાવ' : 'Rate'}</th>
        <th class="col-amt">${isGu ? 'કુલ' : 'Amt'}</th>
      </tr>
    </thead>
    <tbody>
      ${itemsHtml}
    </tbody>
  </table>
  <div class="hr"></div>
  <div class="sum-row bold"><span>${isGu ? `વસ્તુઓ: ${totalItems}` : `Items: ${totalItems}`}</span><span>${isGu ? `કુલ જથ્થો: ${fmtShortNum(totalQty)}` : `Total Qty: ${fmtShortNum(totalQty)}`}</span></div>
  <div class="sum-row"><span>${isGu ? 'ચાલુ બિલ:' : 'Current Bill:'}</span><span class="bold">₹${fmtAmt(invoice.currentBillAmount)}</span></div>
  ${invoice.previousBalance !== 0
      ? `<div class="sum-row"><span>${invoice.previousBalance > 0 ? (isGu ? 'અગાઉની બાકી:' : 'Previous Due:') : (isGu ? 'અગાઉ જમા:' : 'Previous Credit:')}</span><span>₹${fmtAmt(Math.abs(invoice.previousBalance))}</span></div>`
      : ''
    }
  ${invoice.paymentReceived > 0
      ? `<div class="sum-row"><span>${isGu ? 'મળેલ રકમ' : 'Paid'} (${escapeHtml(invoice.paymentMethod || 'CASH')}):</span><span>₹${fmtAmt(invoice.paymentReceived)}</span></div>`
      : ''
    }
  <div class="hr-double"></div>
  <div class="final-row">
    <span>${invoice.finalBalance > 0
      ? isGu
        ? 'આખરી બાકી:'
        : 'FINAL DUE:'
      : invoice.finalBalance < 0
        ? isGu
          ? 'આખરી જમા:'
          : 'FINAL CREDIT:'
        : isGu
          ? '✓ સંપૂર્ણ ચૂકવેલ છે'
          : '✓ FULLY PAID'
    }</span>
    <span>${invoice.finalBalance === 0 ? '' : `₹${fmtAmt(Math.abs(invoice.finalBalance))}`}</span>
  </div>
  ${settledDateVal
      ? `<div class="sum-row bold" style="font-size:10px;padding-bottom:2px;"><span>${isGu ? 'ચૂકવેલ સમય:' : 'Settled On:'}</span><span>${escapeHtml(formatBillDate(settledDateVal))}</span></div>`
      : ''
    }
  <div class="hr-double"></div>
  ${invoice.notes ? `<div class="muted">${isGu ? 'નોંધ:' : 'Note:'} ${escapeHtml(invoice.notes)}</div><div class="hr"></div>` : ''}
  <div class="center muted" style="margin-top:6px;">${isGu ? 'આભાર! ફરી પધારશો.' : 'Thank You for Your Business!'}</div>
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">${isGu ? 'થર્મલ રસીદ પ્રિન્ટ કરો' : 'Print Thermal Receipt'}</button>
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  return true;
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
