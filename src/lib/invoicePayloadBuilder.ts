import { InvoiceData, BillLanguage, InvoiceLayoutMode } from './invoicePdfGenerator';

export interface CustomerLike {
  name: string;
  nameGu?: string | null;
  phone?: string | null;
  address?: string | null;
  addressGu?: string | null;
  gstNumber?: string | null;
}

export interface BillLike {
  billNumber: string;
  billDate: string | Date;
  totalAmount: number;
  subtotal?: number | null;
  previousBalance?: number | null;
  paymentReceived?: number | null;
  finalBalance?: number | null;
  paymentMethod?: string | null;
  settledAmount?: number | null;
  settledAt?: string | Date | null;
  updatedAt?: string | Date | null;
  status?: string;
  paidAmount?: number;
  remainingDue?: number;
  notes?: string | null;
  items?: any[];
}

/**
 * Single source of truth for constructing invoice PDF payload across the entire application.
 * Guarantees that settledAt, balances, customer details, and item counts are 100% consistent everywhere.
 */
export function buildInvoicePayload(
  bill: BillLike,
  customer?: CustomerLike | null,
  options?: {
    language?: BillLanguage;
    layoutMode?: InvoiceLayoutMode;
    settledAt?: Date | string | null;
    notes?: string | null;
  }
): InvoiceData {
  const isPaid = bill.status === 'PAID';
  const prevBal = Number(bill.previousBalance ?? 0);
  const rawPayRecd =
    bill.paymentReceived !== undefined && bill.paymentReceived !== null
      ? Number(bill.paymentReceived)
      : null;
  const effectivePaid =
    rawPayRecd !== null && rawPayRecd > 0
      ? rawPayRecd
      : bill.paidAmount !== undefined && bill.paidAmount > 0
        ? Number(bill.paidAmount)
        : isPaid
          ? bill.totalAmount
          : 0;

  const computedNet = prevBal + Number(bill.totalAmount) - effectivePaid;
  const explicitFinal =
    bill.finalBalance !== undefined && bill.finalBalance !== null
      ? Number(bill.finalBalance)
      : null;
  const effectiveFinalBal =
    explicitFinal !== null
      ? explicitFinal
      : isPaid && prevBal <= 0
        ? 0
        : bill.remainingDue !== undefined
          ? Number(bill.remainingDue)
          : computedNet;

  const trulySettled = effectiveFinalBal <= 0;
  const lang = options?.language || 'en';

  const effectiveMethod =
    isPaid && (!bill.paidAmount || bill.paidAmount === 0) && (!bill.paymentReceived || bill.paymentReceived === 0)
      ? (lang === 'gu' ? 'ખાતા પેટે ચૂકવેલ (Ledger Settled)' : 'Settled via Ledger')
      : (bill.paymentMethod || 'Cash');

  const resolvedSettledAt = trulySettled
    ? options?.settledAt || bill.settledAt || (isPaid ? (bill.updatedAt || bill.billDate) : null)
    : null;

  const rawItems = bill.items && bill.items.length > 0 ? bill.items : [
    {
      productName: bill.notes || 'Wholesale Goods',
      variantName: '',
      quantity: 1,
      unitPrice: bill.totalAmount,
      totalPrice: bill.totalAmount,
    }
  ];

  const layoutMode: InvoiceLayoutMode =
    options?.layoutMode || (rawItems.length > 10 ? 'double' : 'single');

  return {
    billNumber: bill.billNumber,
    billDate: bill.billDate,
    customerName: customer?.name || 'Customer',
    customerNameGu: customer?.nameGu || null,
    customerPhone: customer?.phone || '',
    customerAddress: customer?.address || '',
    customerAddressGu: customer?.addressGu || null,
    customerGstNumber: customer?.gstNumber || null,
    items: rawItems.map((it: any) => ({
      productId: it.productId,
      productName: it.productName,
      productNameGu: it.productNameGu || null,
      rawProductName: it.rawProductName || it.productName,
      variantName: it.variantName || '',
      variantNameGu: it.variantNameGu || null,
      rawVariantName: it.rawVariantName || it.variantName || '',
      pcs: it.pcs || null,
      mrp: it.mrp || null,
      quantity: Number(it.quantity) || 1,
      unitPrice: Number(it.unitPrice) || 0,
      totalPrice: Number(it.totalPrice) || 0,
      isUnavailable: Boolean(it.isUnavailable),
      includeUnavailablePrice: it.includeUnavailablePrice !== false,
      isPreviousPurchase: Boolean(it.isPreviousPurchase),
      sourceDate: it.sourceDate ? String(it.sourceDate) : null,
    })),
    subtotal: bill.subtotal || bill.totalAmount,
    previousBalance: prevBal,
    currentBillAmount: bill.totalAmount,
    paymentReceived: effectivePaid,
    finalBalance: effectiveFinalBal,
    paymentMethod: effectiveMethod,
    settledAt: resolvedSettledAt,
    notes: options?.notes !== undefined ? options.notes : bill.notes,
    language: lang,
    layoutMode,
  };
}
