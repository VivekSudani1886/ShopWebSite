'use server';

import prisma, { hasPrismaField } from '@/lib/prisma';
import { attachCustomerGuData, attachSingleCustomerGuData } from '@/lib/customerGuHelper';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath, revalidateTag, updateTag, unstable_cache } from 'next/cache';
import { BillStatus, TransactionType } from '@prisma/client';
import { randomUUID } from 'crypto';
import { formatInvoiceNumber, generateAutoBillNumber } from '@/lib/utils';
import { getAllProductsCached, invalidateProductsMemoryCache, type ProductRecord } from '@/lib/products';
import { resolveProductOrVariantCostPrice } from '@/lib/costingMatch';
import { invalidateCategoriesMemoryCache } from '@/lib/categories';
import { computeCustomerLedgerTotals, isRedundantSettlementPayment, extractExplicitBillSettledAmount } from '@/lib/ledgerUtils';
import { getInvoiceBillIdsCached } from '@/lib/invoiceLogCache';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export interface BillingCustomerItem {
  id: string;
  name: string;
  nameGu?: string | null;
  phone: string;
  address?: string | null;
  addressGu?: string | null;
  gstNumber?: string | null;
  currentBalance: number; // >0 is Due, <0 is Credit, 0 is Settled
  currentDue: number;
  currentCredit: number;
  totalBillsCount: number;
}

export interface CustomerTransactionRecord {
  id: string;
  dateTime: string;
  type: string;
  refNumber: string;
  billAmount: number;
  paidAmount: number;
  dueAmount: number;
  creditAmount: number;
  previousBalance: number;
  newBalance: number;
  paymentMethod?: string | null;
  notes?: string | null;
}

export interface CustomerBillingProfile {
  customer: {
    id: string;
    name: string;
    nameGu?: string | null;
    phone: string;
    address: string | null;
    addressGu?: string | null;
    gstNumber?: string | null;
  };
  currentBalance: number;
  currentDue: number;
  currentCredit: number;
  lastBillAmount: number | null;
  lastBillDate: string | null;
  lastPaidAmount: number | null;
  lastPaymentDate: string | null;
  lastThreeTransactions: CustomerTransactionRecord[];
}

export interface BillingProductVariant {
  name: string;
  nameGu?: string | null;
  price: number;
  mrp?: string | number | null;
  pieces?: string | number | null;
  pcs?: string | number | null;
  isActive?: boolean;
  order?: number;
}

export interface BillingProductOption {
  id: string;
  name: string;
  nameGu?: string | null;
  category: string | null;
  description?: string | null;
  price: number | null;
  imageUrl?: string | null;
  isActive: boolean;
  variants: BillingProductVariant[];
}

export interface BillItemInput {
  productId?: string;
  productName: string;
  variantName?: string;
  quantity: number;
  unitPrice: number;
  isPriceExcluded?: boolean;
  isPreviousPurchase?: boolean;
  sourceDate?: string | null;
}

export interface CreateInvoiceInput {
  customerId: string;
  items: BillItemInput[];
  paymentReceived: number;
  paymentMethod: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING';
  notes?: string;
  billDate?: string;
  mergedChallanIds?: string[];
}

function revalidateBillingData(customerId?: string) {
  try {
    if (typeof updateTag === 'function') {
      updateTag('owner-metrics');
      updateTag('owner-customers');
      updateTag('billing-history');
      if (customerId) updateTag(`customer-${customerId}`);
    }
    revalidateTag('owner-metrics', 'max');
    revalidateTag('owner-customers', 'max');
    revalidateTag('billing-history', 'max');
    if (customerId) {
      revalidateTag(`customer-${customerId}`, 'max');
    }
  } catch (e) {
    console.error('revalidateBillingData error:', e);
  }
  if (customerId) {
    revalidatePath(`/owner/customers/${customerId}`);
  }
  revalidatePath('/owner/customers');
  revalidatePath('/owner/billing');
  revalidatePath('/owner/billing/history');
  revalidatePath('/owner');
}

/**
 * Calculates a customer's exact running account balance from all their bills and payments.
 */
async function calculateCustomerRunningBalance(customerId: string): Promise<number> {
  const [bills, payments] = await Promise.all([
    prisma.bill.findMany({
      where: { customerId, isActive: true },
      select: {
        id: true,
        totalAmount: true,
        settledAmount: true,
        status: true,
        isActive: true,
        notes: true,
      },
    }),
    prisma.payment.findMany({
      where: { customerId, isActive: true },
      select: {
        id: true,
        billId: true,
        amount: true,
        isActive: true,
        notes: true,
      },
    }),
  ]);

  const { rawNetBalance } = computeCustomerLedgerTotals(bills, payments);
  return rawNetBalance;
}

const getCachedBillingCustomersData = unstable_cache(
  async (): Promise<BillingCustomerItem[]> => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }
    const rawCustomers = await prisma.customer.findMany({
      include: {
        bills: {
          where: { isActive: true },
          select: {
            id: true,
            totalAmount: true,
            settledAmount: true,
            status: true,
            isActive: true,
            notes: true,
          },
        },
        payments: {
          where: { isActive: true },
          select: {
            id: true,
            billId: true,
            amount: true,
            isActive: true,
            notes: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const customers = await attachCustomerGuData(rawCustomers);

    return customers.map((c) => {
      const { rawNetBalance, totalDue, totalCredit } = computeCustomerLedgerTotals(c.bills, c.payments);

      return {
        id: c.id,
        name: c.name,
        nameGu: c.nameGu ?? null,
        phone: c.phone,
        address: c.address ?? null,
        addressGu: c.addressGu ?? null,
        gstNumber: (c as any).gstNumber ?? null,
        currentBalance: rawNetBalance,
        currentDue: totalDue,
        currentCredit: totalCredit,
        totalBillsCount: c.bills.length,
      };
    });
  },
  ['billing-customers-list'],
  { tags: ['owner-customers', 'owner-metrics'], revalidate: 300 }
);

/**
 * Loads all customers for the billing dropdown with current running balances.
 * Cached via unstable_cache and invalidated immediately on any bill/payment/customer change.
 */
export async function getBillingCustomers(): Promise<BillingCustomerItem[]> {
  await requireAdmin();
  if (isDummyMode()) {
    return getDummyStore().customers.map((c) => ({
      id: c.id,
      name: c.name,
      nameGu: c.nameGu,
      phone: c.phone,
      address: c.address,
      addressGu: c.addressGu,
      gstNumber: c.gstNumber,
      currentBalance: c.totalDue > 0 ? c.totalDue : c.totalJama > 0 ? -c.totalJama : 0,
      currentDue: c.totalDue,
      currentCredit: c.totalJama,
      totalBillsCount: c.totalBillsCount,
    }));
  }
  return getCachedBillingCustomersData();
}

/**
 * Loads detailed billing profile for a selected customer:
 * - Current balance
 * - Highlights (last bill amount/date, last paid amount/date)
 * - Last three transactions with full details
 * - Real-time Gujarati fields directly attached
 */
export async function getCustomerBillingProfile(customerId: string): Promise<CustomerBillingProfile | null> {
  await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const c = store.customers.find((x) => x.id === customerId);
    if (!c) return null;
    const custBills = store.bills.filter((b) => b.customer.id === customerId);
    const currentBalance = c.totalDue > 0 ? c.totalDue : c.totalJama > 0 ? -c.totalJama : 0;
    return {
      customer: {
        id: c.id,
        name: c.name,
        nameGu: c.nameGu,
        phone: c.phone,
        address: c.address,
        addressGu: c.addressGu,
        gstNumber: c.gstNumber,
      },
      currentBalance,
      currentDue: c.totalDue,
      currentCredit: c.totalJama,
      lastBillAmount: c.recentBillAmount,
      lastBillDate: c.recentBillDate,
      lastPaidAmount: custBills[0]?.paymentReceived ?? null,
      lastPaymentDate: custBills[0]?.settledAt ?? null,
      lastThreeTransactions: custBills.slice(0, 3).map((b) => ({
        id: b.id,
        dateTime: b.billDate,
        type: 'BILL',
        refNumber: b.billNumber,
        billAmount: b.totalAmount,
        paidAmount: b.paymentReceived,
        dueAmount: Math.max(0, b.finalBalance),
        creditAmount: Math.max(0, -b.finalBalance),
        previousBalance: b.previousBalance,
        newBalance: b.finalBalance,
        paymentMethod: b.paymentMethod,
        notes: b.notes,
      })),
    };
  }

  const rawCustomer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      transactions: {
        orderBy: { createdAt: 'desc' },
        take: 3,
      },
      bills: {
        where: { isActive: true },
        orderBy: { billDate: 'desc' },
        take: 5,
        include: {
          payments: {
            where: { isActive: true },
            orderBy: { paymentDate: 'desc' },
          },
        },
      },
      payments: {
        where: { isActive: true },
        orderBy: { paymentDate: 'desc' },
        take: 5,
      },
    },
  });

  if (!rawCustomer) return null;

  const customer = (await attachSingleCustomerGuData(rawCustomer)) || rawCustomer;

  const currentBalance = await calculateCustomerRunningBalance(customerId);
  const currentDue = Math.max(0, currentBalance);
  const currentCredit = Math.max(0, -currentBalance);

  // Last bill highlight
  const lastBill = customer.bills.length > 0 ? customer.bills[0] : null;
  const lastBillAmount = lastBill ? Number(lastBill.totalAmount) : null;
  const lastBillDate = lastBill ? lastBill.billDate.toISOString() : null;

  // Build quick map of fetched bills to filter out any redundant settlement payments
  const recentBillMap = new Map(
    customer.bills.map((b) => [
      b.id,
      {
        directSettled:
          b.settledAmount !== null && b.settledAmount !== undefined
            ? Number(b.settledAmount)
            : null,
        status: b.status,
      },
    ])
  );

  const validRecentPayments = customer.payments.filter(
    (p) => Number(p.amount) > 0 && !isRedundantSettlementPayment(p, recentBillMap)
  );

  // Last payment highlight: compare latest standalone payment vs latest bill with direct settlement
  const latestStandalonePayment = validRecentPayments[0] || null;
  const latestSettledBill =
    customer.bills.find((b) => Number(b.settledAmount || b.paymentReceived || 0) > 0) || null;

  const standaloneTime = latestStandalonePayment
    ? new Date(latestStandalonePayment.paymentDate).getTime()
    : -1;
  const settledBillDate = latestSettledBill
    ? new Date(latestSettledBill.settledAt || latestSettledBill.billDate)
    : null;
  const settledBillTime = settledBillDate ? settledBillDate.getTime() : -1;

  let lastPaidAmount: number | null = null;
  let lastPaymentDate: string | null = null;
  if (standaloneTime >= settledBillTime && latestStandalonePayment) {
    lastPaidAmount = Number(latestStandalonePayment.amount);
    lastPaymentDate = latestStandalonePayment.paymentDate.toISOString();
  } else if (latestSettledBill && settledBillDate) {
    lastPaidAmount = Number(latestSettledBill.settledAmount || latestSettledBill.paymentReceived || 0);
    lastPaymentDate = settledBillDate.toISOString();
  }

  // Build last three transactions:
  // If CustomerTransaction entries exist, use them. Otherwise synthesize from recent bills/payments.
  let lastThreeTransactions: CustomerTransactionRecord[] = [];

  if (customer.transactions && customer.transactions.length > 0) {
    lastThreeTransactions = customer.transactions.map((tx) => {
      const amt = Number(tx.amount);
      const isBill = tx.type === 'BILL';
      const prevBal = Number(tx.previousBalance);
      const newBal = Number(tx.newBalance);

      return {
        id: tx.id,
        dateTime: tx.createdAt.toISOString(),
        type: tx.type,
        refNumber: tx.referenceNumber || '-',
        billAmount: isBill ? amt : 0,
        paidAmount: !isBill ? amt : 0,
        dueAmount: Math.max(0, newBal),
        creditAmount: Math.max(0, -newBal),
        previousBalance: prevBal,
        newBalance: newBal,
        paymentMethod: tx.paymentMethod,
        notes: tx.notes,
      };
    });
  } else {
    // Graceful backward-compatible synthesis for customers with legacy records
    const combined: Array<{
      date: Date;
      type: string;
      ref: string;
      amount: number;
      isBill: boolean;
      notes?: string | null;
    }> = [];

    customer.bills.forEach((b) => {
      combined.push({
        date: b.billDate,
        type: 'BILL',
        ref: b.billNumber,
        amount: Number(b.totalAmount),
        isBill: true,
        notes: b.notes,
      });
    });

    validRecentPayments.forEach((p) => {
      combined.push({
        date: p.paymentDate,
        type: 'PAYMENT',
        ref: 'PAYMENT',
        amount: Number(p.amount),
        isBill: false,
        notes: p.notes,
      });
    });

    customer.bills.forEach((b) => {
      const settled = Number(b.settledAmount || b.paymentReceived || 0);
      if (settled > 0) {
        combined.push({
          date: b.settledAt || b.billDate,
          type: 'PAYMENT',
          ref: b.billNumber,
          amount: settled,
          isBill: false,
          notes: `Paid for ${b.billNumber}`,
        });
      }
    });

    combined.sort((a, b) => b.date.getTime() - a.date.getTime());
    const recentSlice = combined.slice(0, 3);

    lastThreeTransactions = recentSlice.map((entry, idx) => ({
      id: `legacy-${idx}-${entry.date.getTime()}`,
      dateTime: entry.date.toISOString(),
      type: entry.type,
      refNumber: entry.ref,
      billAmount: entry.isBill ? entry.amount : 0,
      paidAmount: !entry.isBill ? entry.amount : 0,
      dueAmount: currentDue,
      creditAmount: currentCredit,
      previousBalance: currentBalance,
      newBalance: currentBalance,
      notes: entry.notes,
    }));
  }

  return {
    customer: {
      id: customer.id,
      name: customer.name,
      nameGu: customer.nameGu,
      phone: customer.phone,
      address: customer.address,
      addressGu: customer.addressGu,
      gstNumber: (customer as any).gstNumber ?? null,
    },
    currentBalance,
    currentDue,
    currentCredit,
    lastBillAmount,
    lastBillDate,
    lastPaidAmount,
    lastPaymentDate,
    lastThreeTransactions,
  };
}

/**
 * Quick creates a new customer directly from the billing screen.
 * Automatically checks duplicate phone number.
 */
export async function createQuickCustomer(data: {
  name: string;
  nameGu?: string;
  phone: string;
  address?: string;
  addressGu?: string;
}) {
  const user = await requireAdmin();

  const name = data.name.trim();
  const phone = data.phone.trim();
  const nameGu = data.nameGu?.trim() || null;
  const addressGu = data.addressGu?.trim() || null;

  if (!name) {
    return { success: false, error: 'Customer or shop name is required.' };
  }

  if (!phone || phone.replace(/\D/g, '').length < 10) {
    return { success: false, error: 'A valid 10-digit mobile number is required.' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const existingDummy = store.customers.find((c) => c.phone === phone);
    if (existingDummy) {
      return {
        success: false,
        error: `A customer with mobile ${phone} already exists (${existingDummy.name}).`,
        existingCustomerId: existingDummy.id,
      };
    }
    const newId = `dummy-cust-${Date.now()}`;
    store.customers.unshift({
      id: newId,
      name,
      nameGu,
      phone,
      address: data.address?.trim() || null,
      addressGu,
      gstNumber: null,
      notes: null,
      createdAt: new Date().toISOString(),
      totalDue: 0,
      totalJama: 0,
      totalBilled: 0,
      totalPaid: 0,
      totalBillsCount: 0,
      pendingBillsCount: 0,
      recentBillDate: null,
      recentBillAmount: null,
      portalEnabled: false,
      portalPinPlain: null,
      portalShareToken: null,
    });
    revalidateBillingData(newId);
    return {
      success: true,
      customer: {
        id: newId,
        name,
        nameGu,
        phone,
        address: data.address?.trim() || null,
        addressGu,
        currentBalance: 0,
        currentDue: 0,
        currentCredit: 0,
        totalBillsCount: 0,
      },
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  const existing = await prisma.customer.findUnique({
    where: { phone },
  });

  if (existing) {
    return {
      success: false,
      error: `A customer with mobile ${phone} already exists (${existing.name}).`,
      existingCustomerId: existing.id,
    };
  }

  try {
    const customerCreateData: any = {
      name,
      phone,
      address: data.address?.trim() || null,
    };
    if (hasPrismaField('Customer', 'nameGu')) {
      customerCreateData.nameGu = nameGu;
      customerCreateData.addressGu = addressGu;
    }
    const customer = await prisma.customer.create({
      data: customerCreateData,
    });
    const finalNameGu = nameGu || null;
    const finalAddressGu = addressGu || null;
    if (finalNameGu || finalAddressGu) {
      try {
        await prisma.$executeRaw`
          UPDATE "Customer"
          SET "nameGu" = ${finalNameGu}, "addressGu" = ${finalAddressGu}
          WHERE "id" = ${customer.id}
        `;
      } catch { }
    }

    await prisma.activityLog.create({
      data: {
        userEmail: user.email || user.username,
        action: 'CREATE_CUSTOMER_QUICK',
        details: { customerId: customer.id, name: customer.name, phone: customer.phone },
      },
    });

    revalidateBillingData(customer.id);

    return {
      success: true,
      customer: {
        id: customer.id,
        name: customer.name,
        nameGu: finalNameGu,
        phone: customer.phone,
        address: customer.address,
        addressGu: finalAddressGu,
        currentBalance: 0,
        currentDue: 0,
        currentCredit: 0,
        totalBillsCount: 0,
      },
    };
  } catch (err: any) {
    console.error('Failed to create quick customer:', err);
    return { success: false, error: err.message || 'Failed to create customer.' };
  }
}

/**
 * Loads ALL products (including inactive ones) and their variants for owner billing.
 * Public customer store continues to filter to active products only.
 */
export async function getBillingProducts(): Promise<BillingProductOption[]> {
  await requireAdmin();

  const products = await getAllProductsCached();

  return products.map((p) => {
    let variants: BillingProductVariant[] = [];
    if (p.variants) {
      try {
        const raw = typeof p.variants === 'string' ? JSON.parse(p.variants) : p.variants;
        if (Array.isArray(raw)) {
          variants = raw
            .map((v, idx) => ({
              name: String(v.name || 'Standard Pack').trim(),
              nameGu: v.nameGu ? String(v.nameGu).trim() : null,
              price: Number(v.price || 0),
              mrp: v.perPieceMrp || v.mrp || null,
              pieces: v.pieces || v.pcs || null,
              pcs: v.pieces || v.pcs || null,
              isActive: v.isActive !== false && v.isActive !== 'false',
              order:
                v.order !== undefined && v.order !== null && v.order !== ''
                  ? Number(v.order)
                  : idx + 1,
            }))
            .sort((a, b) => Number(a.order) - Number(b.order));
        }
      } catch (e) {
        console.error('Failed parsing variants for product', p.id, e);
      }
    }

    return {
      id: p.id,
      name: p.name,
      nameGu: p.nameGu ?? null,
      category: p.category,
      description: p.description,
      price: p.price ? Number(p.price) : null,
      imageUrl: p.imageUrl,
      isActive: p.isActive,
      variants,
    };
  });
}

/**
 * Creates and finalizes a wholesale bill with items, payment, and customer ledger entry.
 * Uses Prisma $transaction for complete database atomicity.
 */
export async function createBillingInvoice(input: CreateInvoiceInput) {
  const user = await requireAdmin();

  if (!input.customerId) {
    return { success: false, error: 'Customer is required.' };
  }

  if (!input.items || input.items.length === 0) {
    return { success: false, error: 'At least one product item is required.' };
  }

  // Validate items
  for (const item of input.items) {
    if (!item.productName?.trim()) {
      return { success: false, error: 'Product name cannot be empty.' };
    }
    if (typeof item.quantity !== 'number' || item.quantity <= 0 || !Number.isInteger(item.quantity)) {
      return { success: false, error: `Invalid quantity for ${item.productName}. Must be 1 or greater.` };
    }
    if (typeof item.unitPrice !== 'number' || item.unitPrice < 0 || isNaN(item.unitPrice)) {
      return { success: false, error: `Invalid price for ${item.productName}. Price cannot be negative.` };
    }
  }

  const paymentReceived = Number(input.paymentReceived || 0);
  if (isNaN(paymentReceived) || paymentReceived < 0) {
    return { success: false, error: 'Payment received cannot be negative.' };
  }

  // Server-side calculation of subtotal: exclude price of items where isPriceExcluded is true
  const subtotal = input.items.reduce((sum, item) => {
    if (item.isPriceExcluded) return sum;
    return sum + item.quantity * item.unitPrice;
  }, 0);
  const currentBillAmount = subtotal;

  const now = input.billDate ? new Date(input.billDate) : new Date();

  if (isDummyMode()) {
    const store = getDummyStore();
    const cust = store.customers.find((c) => c.id === input.customerId);
    if (!cust) {
      return { success: false, error: 'Selected customer does not exist.' };
    }
    const previousBalance = cust.totalDue > 0 ? cust.totalDue : cust.totalJama > 0 ? -cust.totalJama : 0;
    const finalBalance = previousBalance + currentBillAmount - paymentReceived;
    const billId = `dummy-bill-${Date.now()}`;
    const billNumber = generateAutoBillNumber(now, cust.name);
    const status: 'PAID' | 'PARTIAL' | 'PENDING' =
      finalBalance <= 0 ? 'PAID' : paymentReceived > 0 ? 'PARTIAL' : 'PENDING';

    const mappedItems = input.items.map((i, idx) => ({
      id: `dummy-bi-${Date.now()}-${idx}`,
      productId: i.productId ?? null,
      productName: i.productName,
      productNameGu: null,
      variantName: i.variantName ?? null,
      variantNameGu: null,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      totalPrice: i.isPriceExcluded ? 0 : i.quantity * i.unitPrice,
      isPreviousPurchase: Boolean(i.isPreviousPurchase),
      sourceDate: i.sourceDate ?? null,
    }));

    store.bills.unshift({
      entryType: 'BILL',
      id: billId,
      billNumber,
      billDate: now.toISOString(),
      isInvoice: true,
      customer: {
        id: cust.id,
        name: cust.name,
        nameGu: cust.nameGu,
        phone: cust.phone,
        address: cust.address,
        addressGu: cust.addressGu,
        gstNumber: cust.gstNumber,
      },
      isActive: true,
      totalAmount: currentBillAmount,
      subtotal: currentBillAmount,
      previousBalance,
      paymentReceived,
      finalBalance,
      runningBalance: finalBalance,
      settledAmount: paymentReceived,
      paymentMethod: input.paymentMethod,
      status,
      settledAt: paymentReceived > 0 ? now.toISOString() : null,
      notes: input.notes?.trim() || null,
      attachmentUrl: null,
      itemCount: mappedItems.length,
      items: mappedItems,
    });

    cust.totalDue = finalBalance > 0 ? finalBalance : 0;
    cust.totalJama = finalBalance < 0 ? Math.abs(finalBalance) : 0;
    cust.totalBilled += currentBillAmount;
    cust.totalPaid += paymentReceived;
    cust.totalBillsCount += 1;
    if (status !== 'PAID') cust.pendingBillsCount += 1;
    cust.recentBillDate = now.toISOString();
    cust.recentBillAmount = currentBillAmount;

    revalidatePath('/owner/billing');
    revalidatePath('/owner/billing/history');
    revalidatePath('/owner/customers');

    return {
      success: true,
      invoice: {
        billId,
        billNumber,
        billDate: now.toISOString(),
        customerName: cust.name,
        customerNameGu: cust.nameGu,
        customerPhone: cust.phone,
        customerAddress: cust.address,
        customerAddressGu: cust.addressGu,
        customerGstNumber: cust.gstNumber,
        items: input.items.map((i) => ({
          ...i,
          totalPrice: i.isPriceExcluded ? 0 : i.quantity * i.unitPrice,
        })),
        subtotal: currentBillAmount,
        previousBalance,
        currentBillAmount,
        paymentReceived,
        finalBalance,
        paymentMethod: input.paymentMethod,
        notes: input.notes?.trim() || null,
      },
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Fetch customer and compute exact running balance before this bill
      const customer = await tx.customer.findUnique({
        where: { id: input.customerId },
        include: {
          bills: {
            where: { isActive: true },
            select: { id: true, totalAmount: true, settledAmount: true, status: true, isActive: true, notes: true },
          },
          payments: {
            where: { isActive: true },
            select: { id: true, billId: true, amount: true, isActive: true, notes: true },
          },
        },
      });

      if (!customer) {
        throw new Error('Customer not found.');
      }

      // Server-side duplicate-submission guard (prevents duplicate bills on refresh/retry within 12s)
      const recentCutoff = new Date(Date.now() - 12_000);
      const recentSameBill = await tx.bill.findFirst({
        where: {
          customerId: input.customerId,
          isActive: true,
          totalAmount: currentBillAmount,
          paymentReceived,
          createdAt: { gte: recentCutoff },
        },
        select: {
          id: true,
          billNumber: true,
          _count: { select: { items: true } },
        },
      });
      if (recentSameBill && recentSameBill._count.items === input.items.length) {
        throw new Error(
          `Duplicate bill prevented (${recentSameBill.billNumber} was just saved). Please refresh the page.`
        );
      }

      // Generate consistent bill number in format: BILL_customername_ddmmyyyy_hhmmss
      let billNumber = generateAutoBillNumber(now, customer.name);
      const existingBill = await tx.bill.findUnique({
        where: { billNumber },
        select: { id: true },
      });
      if (existingBill) {
        billNumber = `${billNumber}_${Math.floor(10 + Math.random() * 90)}`;
      }

      const { rawNetBalance: previousBalance } = computeCustomerLedgerTotals(
        customer.bills,
        customer.payments
      );

      // 2. Compute final balance according to formula:
      // Final Balance = Previous Balance + Current Bill Amount - Payment Received
      const finalBalance = previousBalance + currentBillAmount - paymentReceived;

      // 3. Determine Bill status (never mark PAID/settled when customer still has finalBalance > 0;
      // mark PAID whenever finalBalance <= 0 — including when prior advance credit covers the bill)
      let billStatus: BillStatus = BillStatus.PENDING;
      if (finalBalance <= 0) {
        billStatus = BillStatus.PAID;
      } else if (paymentReceived > 0) {
        billStatus = BillStatus.PARTIAL;
      }

      // Lookup costPrice snapshot for each product/variant (by productId or productName fallback)
      const prodIds = Array.from(
        new Set(input.items.map((it) => it.productId).filter((id): id is string => Boolean(id)))
      );
      const missingIdNames = Array.from(
        new Set(
          input.items
            .filter((it) => !it.productId && it.productName?.trim())
            .map((it) => it.productName.trim())
        )
      );
      const costProducts =
        prodIds.length > 0 || missingIdNames.length > 0
          ? await tx.product.findMany({
            where: {
              OR: [
                ...(prodIds.length > 0 ? [{ id: { in: prodIds } }] : []),
                ...(missingIdNames.length > 0
                  ? [
                      { name: { in: missingIdNames, mode: 'insensitive' as const } },
                      { nameGu: { in: missingIdNames, mode: 'insensitive' as const } },
                    ]
                  : []),
              ],
            },
            select: { id: true, name: true, nameGu: true, costPrice: true, variants: true },
          })
          : [];
      const costProdMap = new Map(costProducts.map((p) => [p.id, p]));
      const costProdByNameMap = new Map<string, (typeof costProducts)[number]>();
      for (const p of costProducts) {
        costProdByNameMap.set(p.name.toLowerCase().trim(), p);
        if (p.nameGu) costProdByNameMap.set(p.nameGu.toLowerCase().trim(), p);
      }

      const resolveItemCostPrice = (item: BillItemInput): number | null => {
        const p =
          (item.productId ? costProdMap.get(item.productId) : undefined) ??
          costProdByNameMap.get(item.productName.toLowerCase().trim());
        return resolveProductOrVariantCostPrice(p, item.variantName, item.unitPrice);
      };

      // 4 & 5. Create the Bill + BillItems in one DB round-trip (paymentReceived & settledAmount
      // store the payment directly on the Bill so Customer Ledger never gets a duplicate payment entry)
      const createdBill = await tx.bill.create({
        data: {
          customerId: customer.id,
          billNumber,
          billDate: now,
          totalAmount: currentBillAmount,
          subtotal: currentBillAmount,
          previousBalance,
          paymentReceived,
          finalBalance,
          paymentMethod: input.paymentMethod,
          settledAmount: paymentReceived > 0 ? paymentReceived : null,
          settledAt: billStatus === BillStatus.PAID ? now : null,
          status: billStatus,
          isActive: true,
          notes: input.notes?.trim() || null,
          items: {
            createMany: {
              data: input.items.map((item) => ({
                productId: item.productId || null,
                productName: item.productName.trim(),
                variantName: item.variantName?.trim() || null,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                costPrice: resolveItemCostPrice(item),
                totalPrice: item.isPriceExcluded ? 0 : item.quantity * item.unitPrice,
                ...(hasPrismaField('BillItem', 'isPreviousPurchase')
                  ? {
                      isPreviousPurchase: Boolean(item.isPreviousPurchase),
                      sourceDate: item.sourceDate ? new Date(item.sourceDate) : null,
                    }
                  : {}),
              })),
            },
          },
        },
      });

      if (!hasPrismaField('BillItem', 'isPreviousPurchase') && input.items.some((it) => it.isPreviousPurchase)) {
        try {
          const prevItems = input.items.filter((it) => it.isPreviousPurchase);
          for (const it of prevItems) {
            const sDate = it.sourceDate ? new Date(it.sourceDate) : null;
            await tx.$executeRaw`
              UPDATE "BillItem"
              SET "isPreviousPurchase" = true, "sourceDate" = ${sDate}
              WHERE "ctid" = (
                SELECT "ctid" FROM "BillItem"
                WHERE "billId" = ${createdBill.id}
                  AND "productName" = ${it.productName.trim()}
                  AND "quantity" = ${it.quantity}
                  AND COALESCE("isPreviousPurchase", false) = false
                LIMIT 1
              )
            `;
          }
        } catch { }
      }

      if (input.mergedChallanIds && input.mergedChallanIds.length > 0) {
        if ((tx as any).pendingChallan) {
          await tx.pendingChallan.deleteMany({
            where: {
              id: { in: input.mergedChallanIds },
              customerId: customer.id,
            },
          });
        } else {
          for (const cid of input.mergedChallanIds) {
            await tx.$executeRaw`
              DELETE FROM "PendingChallan"
              WHERE "id" = ${cid} AND "customerId" = ${customer.id}
            `;
          }
        }
      }

      // 6. Update Customer Ledger Transactions in a single batch (Debit + optional Credit)
      const txEntries: Array<{
        customerId: string;
        billId: string;
        type: TransactionType;
        referenceNumber: string;
        amount: number;
        previousBalance: number;
        newBalance: number;
        paymentMethod?: string;
        notes: string;
        createdAt: Date;
      }> = [
          {
            customerId: customer.id,
            billId: createdBill.id,
            type: TransactionType.BILL,
            referenceNumber: billNumber,
            amount: currentBillAmount,
            previousBalance,
            newBalance: previousBalance + currentBillAmount,
            notes: `New wholesale bill: ${billNumber}`,
            createdAt: now,
          },
        ];

      if (paymentReceived > 0) {
        const txType =
          paymentReceived > currentBillAmount
            ? TransactionType.ADVANCE
            : TransactionType.PAYMENT;
        txEntries.push({
          customerId: customer.id,
          billId: createdBill.id,
          type: txType,
          referenceNumber: billNumber,
          amount: paymentReceived,
          previousBalance: previousBalance + currentBillAmount,
          newBalance: finalBalance,
          paymentMethod: input.paymentMethod,
          notes: `Payment received via ${input.paymentMethod} for ${billNumber}`,
          createdAt: new Date(now.getTime() + 1000), // Ensure strict chronological sorting
        });
      }

      await tx.customerTransaction.createMany({
        data: txEntries,
      });

      // Fetch customer's real nameGu and addressGu directly via SQL to guarantee fresh data
      let customerNameGu = (customer as any).nameGu ?? null;
      let customerAddressGu = (customer as any).addressGu ?? null;
      let customerGstNumber = (customer as any).gstNumber ?? null;
      try {
        const rawGu: Array<{ nameGu: string | null; addressGu: string | null; gstNumber: string | null }> = await tx.$queryRaw`
          SELECT "nameGu", "addressGu", "gstNumber" FROM "Customer" WHERE "id" = ${customer.id} LIMIT 1
        `;
        if (rawGu && rawGu[0]) {
          customerNameGu = rawGu[0].nameGu || customerNameGu;
          customerAddressGu = rawGu[0].addressGu || customerAddressGu;
          customerGstNumber = rawGu[0].gstNumber || customerGstNumber;
        }
      } catch (err) {
        console.error('Failed to query customer raw Gu:', err);
      }

      return {
        billId: createdBill.id,
        billNumber,
        billDate: now.toISOString(),
        customerName: customer.name,
        customerNameGu,
        customerPhone: customer.phone,
        customerAddress: customer.address,
        customerAddressGu,
        customerGstNumber,
        items: input.items.map((i) => ({
          ...i,
          totalPrice: i.isPriceExcluded ? 0 : i.quantity * i.unitPrice,
        })),
        subtotal: currentBillAmount,
        previousBalance,
        currentBillAmount,
        paymentReceived,
        finalBalance,
        paymentMethod: input.paymentMethod,
        notes: input.notes?.trim() || null,
      };
    }, { maxWait: 15000, timeout: 30000 });

    // Log owner activity outside the transaction so it never extends DB transaction lock duration
    void prisma.activityLog
      .create({
        data: {
          userEmail: user.email || user.username,
          action: 'CREATE_BILLING_INVOICE',
          details: {
            billId: result.billId,
            billNumber: result.billNumber,
            customerId: input.customerId,
            customerName: result.customerName,
            totalAmount: currentBillAmount,
            paymentReceived,
            previousBalance: result.previousBalance,
            finalBalance: result.finalBalance,
            itemCount: input.items.length,
          },
        },
      })
      .catch(() => { });

    revalidateBillingData(input.customerId);

    return {
      success: true,
      invoice: result,
    };
  } catch (err: any) {
    console.error('Failed to create billing invoice:', err);
    return {
      success: false,
      error: err.message || 'Failed to generate billing invoice.',
    };
  }
}

export interface BillingHistoryFilter {
  search?: string;
  status?: string;
  dateRange?: string; // 'all' | 'today' | 'yesterday' | 'this_week' | 'this_month'
  activeFilter?: 'ACTIVE' | 'INACTIVE' | 'ALL';
  limit?: number;
}

/**
 * Fetches billing history for the owner billing section.
 */
async function fetchBillingHistoryUncached(filter: BillingHistoryFilter = {}) {
  const effectiveLimit = Math.min(Math.max(Number(filter.limit) || 50, 25), 500);
  const whereClause: any = {
    totalAmount: { gt: 0 },
  };
  const paymentWhereClause: any = {
    amount: { gt: 0 },
  };

  const activeFilter = filter.activeFilter || 'ALL';
  if (activeFilter === 'ACTIVE') {
    whereClause.isActive = true;
    paymentWhereClause.isActive = true;
  } else if (activeFilter === 'INACTIVE') {
    whereClause.isActive = false;
    paymentWhereClause.isActive = false;
  }

  const includePayments =
    !filter.status || filter.status === 'ALL' || filter.status === 'PAID' || filter.status === 'PAYMENT';

  if (filter.status && filter.status !== 'ALL' && filter.status !== 'PAYMENT') {
    whereClause.status = filter.status as BillStatus;
  }

  if (filter.search && filter.search.trim()) {
    const q = filter.search.trim();
    whereClause.OR = [
      { billNumber: { contains: q, mode: 'insensitive' } },
      { customer: { name: { contains: q, mode: 'insensitive' } } },
      { customer: { phone: { contains: q } } },
    ];
    paymentWhereClause.OR = [
      { notes: { contains: q, mode: 'insensitive' } },
      { paymentMethod: { contains: q, mode: 'insensitive' } },
      { customer: { name: { contains: q, mode: 'insensitive' } } },
      { customer: { phone: { contains: q } } },
    ];
  }

  if (filter.dateRange && filter.dateRange !== 'all') {
    const now = new Date();
    let dateCond: any = undefined;
    if (filter.dateRange === 'today') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      dateCond = { gte: startOfDay };
    } else if (filter.dateRange === 'yesterday') {
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfYesterday = new Date(startOfToday);
      startOfYesterday.setDate(startOfYesterday.getDate() - 1);
      dateCond = { gte: startOfYesterday, lt: startOfToday };
    } else if (filter.dateRange === 'this_week') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay());
      startOfWeek.setHours(0, 0, 0, 0);
      dateCond = { gte: startOfWeek };
    } else if (filter.dateRange === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      dateCond = { gte: startOfMonth };
    }
    if (dateCond) {
      whereClause.billDate = dateCond;
      paymentWhereClause.paymentDate = dateCond;
    }
  }

  const [rawBills, rawPayments, allProducts, invoiceBillIds] = await Promise.all([
    filter.status === 'PAYMENT'
      ? Promise.resolve([])
      : prisma.bill.findMany({
        where: whereClause,
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              phone: true,
              address: true,
            },
          },
          items: true,
          payments: {
            select: {
              id: true,
              amount: true,
              paymentDate: true,
              paymentMethod: true,
            },
          },
        },
        orderBy: { billDate: 'desc' },
        take: effectiveLimit,
      }),
    includePayments
      ? prisma.payment.findMany({
        where: paymentWhereClause,
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              phone: true,
              address: true,
            },
          },
          bill: {
            select: {
              id: true,
              totalAmount: true,
              settledAmount: true,
              status: true,
              notes: true,
            },
          },
        },
        orderBy: { paymentDate: 'desc' },
        take: effectiveLimit,
      })
      : Promise.resolve([]),
    getAllProductsCached(),
    getInvoiceBillIdsCached(),
  ]);

  // Build clean server-side product & variant Gujarati lookup
  const prodById = new Map<string, (typeof allProducts)[number]>();
  const prodByName = new Map<string, (typeof allProducts)[number]>();
  for (const p of allProducts) {
    prodById.set(p.id, p);
    if (p.name) {
      prodByName.set(p.name.toLowerCase().trim(), p);
    }
    if (p.nameGu) {
      prodByName.set(p.nameGu.toLowerCase().trim(), p);
    }
  }

  const rawCustomers = [
    ...rawBills.map((b) => b.customer),
    ...rawPayments.map((p) => p.customer),
  ].filter(Boolean) as any[];
  const billIds = rawBills.map((b) => b.id);
  const uniqueCustomerIds = Array.from(
    new Set(rawCustomers.map((c) => c?.id).filter((id): id is string => Boolean(id)))
  );

  const [rawMeta, rawAttachments, customersWithGu, custLedgerBills, custLedgerPayments] = await Promise.all([
    billIds.length > 0 && !hasPrismaField('BillItem', 'isPreviousPurchase')
      ? prisma.$queryRawUnsafe<
        Array<{ id: string; isPreviousPurchase: boolean; sourceDate: Date | null }>
      >(
        `SELECT "id", "isPreviousPurchase", "sourceDate" FROM "BillItem" WHERE "billId" = ANY($1::text[]) AND "isPreviousPurchase" = true`,
        billIds
      ).catch(() => [])
      : Promise.resolve([]),
    billIds.length > 0 && !hasPrismaField('Bill', 'attachmentUrl')
      ? prisma.$queryRawUnsafe<
        Array<{ id: string; attachmentUrl: string | null }>
      >(
        `SELECT "id", "attachmentUrl" FROM "Bill" WHERE "id" = ANY($1::text[]) AND "attachmentUrl" IS NOT NULL`,
        billIds
      ).catch(() => [])
      : Promise.resolve([]),
    attachCustomerGuData(rawCustomers),
    uniqueCustomerIds.length > 0
      ? prisma.bill.findMany({
        where: {
          customerId: { in: uniqueCustomerIds },
          isActive: true,
          totalAmount: { gt: 0 },
        },
        select: {
          id: true,
          customerId: true,
          billDate: true,
          totalAmount: true,
          settledAmount: true,
          status: true,
          notes: true,
        },
      })
      : Promise.resolve([]),
    uniqueCustomerIds.length > 0
      ? prisma.payment.findMany({
        where: {
          customerId: { in: uniqueCustomerIds },
          isActive: true,
          amount: { gt: 0 },
        },
        select: {
          id: true,
          customerId: true,
          billId: true,
          paymentDate: true,
          amount: true,
          notes: true,
        },
      })
      : Promise.resolve([]),
  ]);

  // Compute exact chronological running Net Balance per customer
  const runningBalanceByEntryKey = new Map<string, number>();
  const prevBalanceByEntryKey = new Map<string, number>();
  for (const custId of uniqueCustomerIds) {
    const cBills = custLedgerBills.filter((b) => b.customerId === custId);
    const cPays = custLedgerPayments.filter((p) => p.customerId === custId);
    const billInfo = new Map<string, { directSettled: number | null; status?: string }>();
    const standaloneLinkedByBillId = new Map<string, number>();
    for (const cb of cBills) {
      billInfo.set(cb.id, {
        directSettled: extractExplicitBillSettledAmount(cb),
        status: cb.status,
      });
    }
    for (const cp of cPays) {
      if (!isRedundantSettlementPayment(cp, billInfo) && cp.billId) {
        standaloneLinkedByBillId.set(
          cp.billId,
          (standaloneLinkedByBillId.get(cp.billId) || 0) + Number(cp.amount || 0)
        );
      }
    }

    const timeline: Array<{ key: string; time: number; order: number; debit: number; credit: number }> = [];
    for (const cb of cBills) {
      const explicit = extractExplicitBillSettledAmount(cb);
      const linked = standaloneLinkedByBillId.get(cb.id) || 0;
      const direct =
        explicit !== null
          ? explicit
          : cb.status === 'PAID' && linked === 0
            ? Number(cb.totalAmount || 0)
            : 0;
      timeline.push({
        key: `bill:${cb.id}`,
        time: new Date(cb.billDate).getTime(),
        order: 0,
        debit: Number(cb.totalAmount || 0),
        credit: direct,
      });
    }
    for (const cp of cPays) {
      if (isRedundantSettlementPayment(cp, billInfo)) continue;
      timeline.push({
        key: `pay:${cp.id}`,
        time: new Date(cp.paymentDate).getTime(),
        order: 1,
        debit: 0,
        credit: Number(cp.amount || 0),
      });
    }
    timeline.sort((a, b) => (a.time !== b.time ? a.time - b.time : a.order - b.order));
    let bal = 0;
    for (const item of timeline) {
      prevBalanceByEntryKey.set(item.key, bal);
      bal += item.debit - item.credit;
      runningBalanceByEntryKey.set(item.key, bal);
    }
  }

  const attachmentByBillId = new Map<string, string>();
  for (const row of rawAttachments) {
    if (row.attachmentUrl) attachmentByBillId.set(row.id, row.attachmentUrl);
  }

  const prevMetaByItemId = new Map<string, { isPreviousPurchase: boolean; sourceDate: string | null }>();
  for (const row of rawMeta) {
    prevMetaByItemId.set(row.id, {
      isPreviousPurchase: Boolean(row.isPreviousPurchase),
      sourceDate: row.sourceDate ? new Date(row.sourceDate).toISOString() : null,
    });
  }

  const guMap = new Map(customersWithGu.map((c) => [c.id, c]));

  const billEntries = rawBills.map((b) => {
    const cust = b.customer ? (guMap.get(b.customer.id) || b.customer) : null;
    const isInvoice = invoiceBillIds.has(b.id) || (b.items.length === 0 && /^(?:KSA|BILL)_/i.test(b.billNumber));
    const billAmount = Number(b.totalAmount);
    const settledAmt = b.settledAmount !== null && b.settledAmount !== undefined ? Number(b.settledAmount) : 0;
    const directPaid = b.paymentReceived !== null && b.paymentReceived !== undefined ? Number(b.paymentReceived) : 0;
    const relatedPayments = (b.payments || []).reduce((sum, p) => sum + Number(p.amount), 0);
    const runningBal = runningBalanceByEntryKey.get(`bill:${b.id}`) ?? null;
    const timelinePrevBal = prevBalanceByEntryKey.get(`bill:${b.id}`) ?? null;

    const rawPaid = Math.max(directPaid, settledAmt, relatedPayments);
    const hasExplicitPrev = b.previousBalance !== null && b.previousBalance !== undefined;
    const prevBal =
      timelinePrevBal !== null
        ? timelinePrevBal
        : hasExplicitPrev
          ? Number(b.previousBalance)
          : 0;

    const effectivePaid =
      rawPaid > 0
        ? rawPaid
        : b.status === 'PAID' && prevBal <= 0
          ? billAmount
          : 0;

    const computedFinal = prevBal + billAmount - effectivePaid;
    const effectiveFinalBal =
      runningBal !== null
        ? runningBal
        : b.finalBalance !== null && b.finalBalance !== undefined && Number(b.finalBalance) > 0
          ? Number(b.finalBalance)
          : computedFinal;

    const trulySettled =
      effectiveFinalBal <= 0 &&
      (b.status === 'PAID' || (b.settledAmount !== null && Number(b.settledAmount) >= billAmount));

    return {
      entryType: 'BILL' as const,
      isInvoice,
      id: b.id,
      billNumber: isInvoice ? formatInvoiceNumber(b.billNumber, b.billDate) : b.billNumber,
      billDate: b.billDate.toISOString(),
      customer: b.customer
        ? {
          id: b.customer.id,
          name: b.customer.name,
          nameGu: (cust as any)?.nameGu || null,
          phone: b.customer.phone,
          address: b.customer.address,
          addressGu: (cust as any)?.addressGu || null,
          gstNumber: (cust as any)?.gstNumber || null,
        }
        : {
          id: '',
          name: 'Deleted Customer',
          nameGu: null,
          phone: '',
          address: null,
          addressGu: null,
          gstNumber: null,
        },
      isActive: b.isActive !== false,
      totalAmount: billAmount,
      subtotal: b.subtotal ? Number(b.subtotal) : billAmount,
      previousBalance: prevBal,
      paymentReceived: effectivePaid,
      finalBalance: effectiveFinalBal,
      runningBalance: runningBal,
      settledAmount: settledAmt,
      paymentMethod: trulySettled && directPaid === 0 ? 'Settled via Ledger' : (b.paymentMethod || 'Cash'),
      status: trulySettled ? 'PAID' : effectivePaid > 0 ? 'PARTIAL' : 'PENDING',
      settledAt:
        trulySettled || effectivePaid > 0
          ? b.settledAt
            ? b.settledAt.toISOString()
            : b.payments?.[0]?.paymentDate
              ? b.payments[0].paymentDate.toISOString()
              : b.updatedAt
                ? b.updatedAt.toISOString()
                : b.billDate.toISOString()
          : null,
      notes: b.notes,
      attachmentUrl: (b as any).attachmentUrl || attachmentByBillId.get(b.id) || null,
      itemCount: b.items.length,
      items: b.items.map((i) => {
        const matchedProd =
          (i.productId ? prodById.get(i.productId) : undefined) ??
          prodByName.get(i.productName.toLowerCase().trim());

        const prodGu = matchedProd?.nameGu?.trim() || null;

        let varGu: string | null = null;
        if (matchedProd?.variants && i.variantName) {
          try {
            const rawVars =
              typeof matchedProd.variants === 'string'
                ? JSON.parse(matchedProd.variants)
                : matchedProd.variants;
            if (Array.isArray(rawVars)) {
              const targetVar = i.variantName.toLowerCase().trim();
              const baseVar = targetVar.split('(')[0].trim();
              const foundVar = rawVars.find((v: any) => {
                const vn = String(v?.name || '').toLowerCase().trim();
                const vgu = String(v?.nameGu || '').toLowerCase().trim();
                return vn === targetVar || vn === baseVar || (vgu && (vgu === targetVar || vgu === baseVar));
              });
              if (foundVar?.nameGu) {
                varGu = String(foundVar.nameGu).trim() || null;
              }
            }
          } catch { }
        }

        return {
          id: i.id,
          productId: i.productId ?? null,
          productName: i.productName,
          productNameGu: prodGu,
          variantName: i.variantName,
          variantNameGu: varGu,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice),
          totalPrice: Number(i.totalPrice),
          isPreviousPurchase: Boolean(prevMetaByItemId.get(i.id)?.isPreviousPurchase ?? (i as any).isPreviousPurchase),
          sourceDate:
            prevMetaByItemId.get(i.id)?.sourceDate ??
            ((i as any).sourceDate ? new Date((i as any).sourceDate).toISOString() : null),
        };
      }),
    };
  });

  // Build billInfoMap for filtering out redundant settlement payments
  const paymentBillInfoMap = new Map<string, { directSettled: number | null; status?: string }>();
  for (const p of rawPayments) {
    if (p.bill && !paymentBillInfoMap.has(p.bill.id)) {
      paymentBillInfoMap.set(p.bill.id, {
        directSettled: extractExplicitBillSettledAmount(p.bill),
        status: p.bill.status,
      });
    }
  }

  const paymentEntries = rawPayments
    .filter((p) => !isRedundantSettlementPayment(p, paymentBillInfoMap))
    .map((p) => {
      const custGu = p.customer ? guMap.get(p.customer.id) : null;
      const amt = Number(p.amount || 0);
      return {
        entryType: 'PAYMENT' as const,
        paymentId: p.id,
        id: `pay-${p.id}`,
        billNumber: generateAutoBillNumber(p.paymentDate, 'PAYMENT'),
        billDate: p.paymentDate.toISOString(),
        customer: custGu || p.customer || {
          id: '',
          name: 'General Account',
          nameGu: null,
          phone: '',
          address: null,
          addressGu: null,
          gstNumber: null,
        },
        isActive: p.isActive !== false,
        totalAmount: 0,
        subtotal: 0,
        previousBalance: prevBalanceByEntryKey.get(`pay:${p.id}`) ?? 0,
        paymentReceived: amt,
        finalBalance: 0,
        runningBalance: runningBalanceByEntryKey.get(`pay:${p.id}`) ?? null,
        settledAmount: amt,
        paymentMethod: p.paymentMethod || 'CASH',
        status: 'PAID',
        settledAt: p.paymentDate.toISOString(),
        notes: p.notes || null,
        attachmentUrl: null,
        itemCount: 0,
        items: [],
      };
    });

  return [...billEntries, ...paymentEntries]
    .sort((a, b) => new Date(b.billDate).getTime() - new Date(a.billDate).getTime())
    .slice(0, effectiveLimit);
}

const getCachedBillingHistoryDefault = unstable_cache(
  () => fetchBillingHistoryUncached({}),
  ['billing-history-default-v2'],
  { tags: ['billing-history', 'owner-customers', 'owner-metrics'], revalidate: 120 }
);

/**
 * Fetches billing history for the owner billing history section.
 * Uses unstable_cache for default unfiltered view; invalidated on any bill/payment change.
 */
export async function getBillingHistory(filter: BillingHistoryFilter = {}) {
  await requireAdmin();

  if (isDummyMode()) {
    let items = [...getDummyStore().bills];
    if (filter.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      items = items.filter(
        (b) =>
          b.billNumber.toLowerCase().includes(q) ||
          b.customer.name.toLowerCase().includes(q) ||
          (b.customer.phone && b.customer.phone.includes(q))
      );
    }
    if (filter.status && filter.status !== 'ALL') {
      items = items.filter((b) => b.status === filter.status);
    }
    return items;
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }

  const isDefaultFilter =
    !filter.search?.trim() &&
    (!filter.status || filter.status === 'ALL') &&
    (!filter.dateRange || filter.dateRange === 'all') &&
    (!filter.activeFilter || filter.activeFilter === 'ALL');

  if (isDefaultFilter) {
    return getCachedBillingHistoryDefault();
  }
  return fetchBillingHistoryUncached(filter);
}

export interface CreateAdHocBillingProductInput {
  name: string;
  nameGu?: string | null;
  category: string;
  categoryGu?: string | null;
  variantName: string;
  variantNameGu?: string | null;
  price: number;
  quantity?: number;
  mrp?: string | number | null;
  pcs?: string | number | null;
}

/**
 * Creates an ad-hoc / other product during live billing:
 * - Marked isActive: false so it never displays in the public customer store.
 * - Created or merged in Prisma Product table so it can be referenced by productId in BillItem.
 * - Returns product and variant info ready for immediate insertion into the live bill.
 */
export async function createAdHocBillingProduct(input: CreateAdHocBillingProductInput) {
  await requireAdmin();

  const cleanName = input.name.trim();
  if (!cleanName) {
    return { success: false, error: 'Product name is required.' };
  }

  const cleanCategory = input.category.trim();
  if (!cleanCategory) {
    return { success: false, error: 'Category is required.' };
  }

  const cleanVariantName = input.variantName.trim();
  if (!cleanVariantName) {
    return { success: false, error: 'Variant/Packing name is required.' };
  }

  const price = Number(input.price);
  if (isNaN(price) || price < 0) {
    return { success: false, error: 'Please enter a valid unit price (â‚¹).' };
  }

  const quantity = Math.max(1, Math.floor(Number(input.quantity) || 1));
  const cleanNameGu = input.nameGu?.trim() || null;
  const cleanVariantNameGu = input.variantNameGu?.trim() || null;
  const cleanCategoryGu = input.categoryGu?.trim() || null;

  const newVariantObj: BillingProductVariant = {
    name: cleanVariantName,
    nameGu: cleanVariantNameGu,
    price: price,
    mrp: input.mrp ? String(input.mrp).trim() : null,
    pieces: input.pcs ? String(input.pcs).trim() : null,
    pcs: input.pcs ? String(input.pcs).trim() : null,
    isActive: false,
  };

  if (isDummyMode()) {
    const store = getDummyStore();
    const foundDummy = store.products.find((p) => p.name === cleanName);
    let resolvedDummy: ProductRecord;
    if (foundDummy) {
      const currVars = Array.isArray(foundDummy.variants) ? [...foundDummy.variants] : [];
      currVars.push({
        name: cleanVariantName,
        nameGu: cleanVariantNameGu,
        price,
        mrp: input.mrp ? String(input.mrp).trim() : null,
        pieces: input.pcs ? String(input.pcs).trim() : null,
        isActive: false,
      } as any);
      foundDummy.variants = currVars;
      resolvedDummy = foundDummy;
    } else {
      resolvedDummy = {
        id: `dummy-prod-${Date.now()}`,
        name: cleanName,
        nameGu: cleanNameGu,
        category: cleanCategory,
        description: null,
        price,
        imageUrl: '/logo.svg',
        imagePublicId: null,
        isActive: false,
        variants: [
          {
            name: cleanVariantName,
            nameGu: cleanVariantNameGu,
            price,
            mrp: input.mrp ? String(input.mrp).trim() : null,
            pieces: input.pcs ? String(input.pcs).trim() : null,
            isActive: false,
          } as any,
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.products.unshift(resolvedDummy);
    }
    if (cleanCategory && cleanCategoryGu) {
      store.categoryGuMap[cleanCategory] = cleanCategoryGu;
    }
    return {
      success: true,
      product: {
        id: resolvedDummy.id,
        name: resolvedDummy.name,
        nameGu: cleanNameGu || resolvedDummy.nameGu || null,
        category: resolvedDummy.category,
        price,
        isActive: resolvedDummy.isActive,
        variant: newVariantObj,
        quantity,
      },
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  // Check if product with this exact name already exists in database
  const existing = await prisma.product.findUnique({
    where: { name: cleanName },
  });

  let productRecord;

  if (existing) {
    // Merge new variant into existing product's variants
    let currentVariants: any[] = [];
    if (existing.variants) {
      try {
        currentVariants =
          typeof existing.variants === 'string'
            ? JSON.parse(existing.variants)
            : existing.variants;
        if (!Array.isArray(currentVariants)) currentVariants = [];
      } catch {
        currentVariants = [];
      }
    }

    const vIndex = currentVariants.findIndex(
      (v) => (v.name || '').trim().toLowerCase() === cleanVariantName.toLowerCase()
    );
    if (vIndex >= 0) {
      currentVariants[vIndex] = {
        ...currentVariants[vIndex],
        ...newVariantObj,
      };
    } else {
      currentVariants.push(newVariantObj);
    }

    productRecord = await prisma.product.update({
      where: { id: existing.id },
      data: {
        nameGu: cleanNameGu || existing.nameGu,
        category: cleanCategory || existing.category,
        variants: currentVariants,
      },
    });
  } else {
    // Create new product, strictly marked INACTIVE so it never appears on customer website
    if (hasPrismaField('Product', 'nameGu')) {
      productRecord = await prisma.product.create({
        data: {
          name: cleanName,
          nameGu: cleanNameGu,
          category: cleanCategory,
          price: price,
          variants: [newVariantObj],
          isActive: false, // Inactive in public customer store
        },
      });
    } else {
      productRecord = await prisma.product.create({
        data: {
          name: cleanName,
          category: cleanCategory,
          price: price,
          variants: [newVariantObj],
          isActive: false,
        },
      });
      if (cleanNameGu) {
        await prisma.$executeRaw`
          UPDATE "Product" SET "nameGu" = ${cleanNameGu} WHERE "id" = ${productRecord.id}
        `;
      }
    }
  }

  // Sync category Gujarati name if provided
  if (cleanCategory && cleanCategoryGu) {
    try {
      if (hasPrismaField('CategoryOrder', 'nameGu')) {
        await prisma.categoryOrder.upsert({
          where: { name: cleanCategory },
          update: { nameGu: cleanCategoryGu },
          create: { name: cleanCategory, nameGu: cleanCategoryGu, sortOrder: 9999 },
        });
      }
    } catch { }
  }

  // Invalidate memory caches
  invalidateProductsMemoryCache();
  invalidateCategoriesMemoryCache();

  try {
    (revalidateTag as any)('products', 'max');
    (revalidateTag as any)('categories', 'max');
  } catch { }

  return {
    success: true,
    product: {
      id: productRecord.id,
      name: productRecord.name,
      nameGu: cleanNameGu || productRecord.nameGu || null,
      category: productRecord.category,
      price: price,
      isActive: productRecord.isActive,
      variant: newVariantObj,
      quantity,
    },
  };
}

export interface PendingChallanItemInput {
  productId?: string | null;
  productName: string;
  productNameGu?: string | null;
  variantName?: string | null;
  variantNameGu?: string | null;
  pcs?: string | null;
  mrp?: string | null;
  quantity: number;
  unitPrice: number;
  isPriceExcluded?: boolean;
}

export interface PendingChallanItemDTO {
  id: string;
  productId: string | null;
  productName: string;
  productNameGu: string | null;
  variantName: string | null;
  variantNameGu: string | null;
  pcs: string | null;
  mrp: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isPriceExcluded: boolean;
  addedAt: string;
}

export interface CustomerPendingChallanDTO {
  id: string;
  customerId: string;
  notes: string | null;
  createdAt: string;
  totalAmount: number;
  items: PendingChallanItemDTO[];
}


/**
 * Fetches all open Pending Challans (afternoon/unbilled slips) for a customer.
 */
export async function getCustomerPendingChallans(
  customerId: string
): Promise<CustomerPendingChallanDTO[]> {
  await requireAdmin();
  if (!customerId) return [];
  if (isDummyMode() || !process.env.DATABASE_URL?.trim()) {
    return [];
  }

  if ((prisma as any).pendingChallan) {
    const challans = await prisma.pendingChallan.findMany({
      where: { customerId },
      orderBy: { createdAt: 'asc' },
      include: {
        items: {
          orderBy: { addedAt: 'asc' },
        },
      },
    });

    return challans.map((c) => {
      const items: PendingChallanItemDTO[] = c.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        productName: it.productName,
        productNameGu: it.productNameGu,
        variantName: it.variantName,
        variantNameGu: it.variantNameGu,
        pcs: it.pcs,
        mrp: it.mrp,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.totalPrice),
        isPriceExcluded: it.isPriceExcluded,
        addedAt: it.addedAt.toISOString(),
      }));
      const totalAmount = items.reduce(
        (sum, it) => (it.isPriceExcluded ? sum : sum + it.totalPrice),
        0
      );
      return {
        id: c.id,
        customerId: c.customerId,
        notes: c.notes,
        createdAt: c.createdAt.toISOString(),
        totalAmount,
        items,
      };
    });
  }

  // Raw SQL fallback when Prisma client hasn't been regenerated yet
  const challanRows = await prisma.$queryRaw<
    Array<{ id: string; customerId: string; notes: string | null; createdAt: Date }>
  >`
    SELECT "id", "customerId", "notes", "createdAt"
    FROM "PendingChallan"
    WHERE "customerId" = ${customerId}
    ORDER BY "createdAt" ASC
  `;

  if (challanRows.length === 0) return [];

  const itemRows = await prisma.$queryRaw<
    Array<{
      id: string;
      challanId: string;
      productId: string | null;
      productName: string;
      productNameGu: string | null;
      variantName: string | null;
      variantNameGu: string | null;
      pcs: string | null;
      mrp: string | null;
      quantity: number;
      unitPrice: any;
      totalPrice: any;
      isPriceExcluded: boolean;
      addedAt: Date;
    }>
  >`
    SELECT i.*
    FROM "PendingChallanItem" i
    INNER JOIN "PendingChallan" c ON c."id" = i."challanId"
    WHERE c."customerId" = ${customerId}
    ORDER BY i."addedAt" ASC
  `;

  const itemsByChallan = new Map<string, PendingChallanItemDTO[]>();
  for (const it of itemRows) {
    const list = itemsByChallan.get(it.challanId) || [];
    list.push({
      id: it.id,
      productId: it.productId,
      productName: it.productName,
      productNameGu: it.productNameGu,
      variantName: it.variantName,
      variantNameGu: it.variantNameGu,
      pcs: it.pcs,
      mrp: it.mrp,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unitPrice),
      totalPrice: Number(it.totalPrice),
      isPriceExcluded: Boolean(it.isPriceExcluded),
      addedAt: new Date(it.addedAt).toISOString(),
    });
    itemsByChallan.set(it.challanId, list);
  }

  return challanRows.map((c) => {
    const items = itemsByChallan.get(c.id) || [];
    const totalAmount = items.reduce(
      (sum, it) => (it.isPriceExcluded ? sum : sum + it.totalPrice),
      0
    );
    return {
      id: c.id,
      customerId: c.customerId,
      notes: c.notes,
      createdAt: new Date(c.createdAt).toISOString(),
      totalAmount,
      items,
    };
  });
}

/**
 * Saves current cart items as a Pending Challan (unbilled slip) for a customer.
 * Does NOT create a Bill or affect the customer's ledger balance until merged into a final bill.
 */
export async function savePendingChallan(input: {
  customerId: string;
  items: PendingChallanItemInput[];
  notes?: string;
}) {
  const user = await requireAdmin();

  if (!input.customerId) {
    return { success: false, error: 'Customer is required.' };
  }
  if (!input.items || input.items.length === 0) {
    return { success: false, error: 'At least one item is required to save a pending slip.' };
  }

  for (const item of input.items) {
    if (!item.productName?.trim()) {
      return { success: false, error: 'Product name cannot be empty.' };
    }
    if (typeof item.quantity !== 'number' || item.quantity <= 0 || !Number.isInteger(item.quantity)) {
      return { success: false, error: `Invalid quantity for ${item.productName}.` };
    }
    if (typeof item.unitPrice !== 'number' || item.unitPrice < 0 || isNaN(item.unitPrice)) {
      return { success: false, error: `Invalid price for ${item.productName}.` };
    }
  }

  try {
    if (isDummyMode()) {
      const now = new Date();
      const challanId = `dummy-challan-${Date.now()}`;
      const itemsDto: PendingChallanItemDTO[] = input.items.map((it, idx) => ({
        id: `${challanId}-item-${idx}`,
        productId: it.productId || null,
        productName: it.productName.trim(),
        productNameGu: it.productNameGu?.trim() || null,
        variantName: it.variantName?.trim() || null,
        variantNameGu: it.variantNameGu?.trim() || null,
        pcs: it.pcs ? String(it.pcs) : null,
        mrp: it.mrp ? String(it.mrp) : null,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.isPriceExcluded ? 0 : it.quantity * it.unitPrice,
        isPriceExcluded: Boolean(it.isPriceExcluded),
        addedAt: now.toISOString(),
      }));
      const challanDto: CustomerPendingChallanDTO = {
        id: challanId,
        customerId: input.customerId,
        notes: input.notes?.trim() || null,
        createdAt: now.toISOString(),
        totalAmount: itemsDto.reduce((sum, i) => sum + i.totalPrice, 0),
        items: itemsDto,
      };
      const store = getDummyStore() as any;
      if (!Array.isArray(store.pendingChallans)) store.pendingChallans = [];
      store.pendingChallans.unshift(challanDto);
      revalidateBillingData(input.customerId);
      return { success: true, challan: challanDto };
    }
    if (!process.env.DATABASE_URL?.trim()) {
      return { success: false, error: 'Database is not configured yet.' };
    }

    const now = new Date();
    let challanDto: CustomerPendingChallanDTO;

    if ((prisma as any).pendingChallan) {
      const created = await prisma.pendingChallan.create({
        data: {
          customerId: input.customerId,
          notes: input.notes?.trim() || null,
          items: {
            createMany: {
              data: input.items.map((it) => ({
                productId: it.productId || null,
                productName: it.productName.trim(),
                productNameGu: it.productNameGu?.trim() || null,
                variantName: it.variantName?.trim() || null,
                variantNameGu: it.variantNameGu?.trim() || null,
                pcs: it.pcs ? String(it.pcs) : null,
                mrp: it.mrp ? String(it.mrp) : null,
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                totalPrice: it.isPriceExcluded ? 0 : it.quantity * it.unitPrice,
                isPriceExcluded: Boolean(it.isPriceExcluded),
                addedAt: now,
              })),
            },
          },
        },
        include: {
          items: { orderBy: { addedAt: 'asc' } },
        },
      });

      const items: PendingChallanItemDTO[] = created.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        productName: it.productName,
        productNameGu: it.productNameGu,
        variantName: it.variantName,
        variantNameGu: it.variantNameGu,
        pcs: it.pcs,
        mrp: it.mrp,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.totalPrice),
        isPriceExcluded: it.isPriceExcluded,
        addedAt: it.addedAt.toISOString(),
      }));
      const totalAmount = items.reduce(
        (sum, it) => (it.isPriceExcluded ? sum : sum + it.totalPrice),
        0
      );
      challanDto = {
        id: created.id,
        customerId: created.customerId,
        notes: created.notes,
        createdAt: created.createdAt.toISOString(),
        totalAmount,
        items,
      };
    } else {
      // Raw SQL fallback when Prisma client hasn't been regenerated yet
      const challanId = randomUUID();
      const notesVal = input.notes?.trim() || null;
      const itemsDto: PendingChallanItemDTO[] = input.items.map((it) => {
        const isExcl = Boolean(it.isPriceExcluded);
        const tot = isExcl ? 0 : it.quantity * it.unitPrice;
        return {
          id: randomUUID(),
          productId: it.productId || null,
          productName: it.productName.trim(),
          productNameGu: it.productNameGu?.trim() || null,
          variantName: it.variantName?.trim() || null,
          variantNameGu: it.variantNameGu?.trim() || null,
          pcs: it.pcs ? String(it.pcs) : null,
          mrp: it.mrp ? String(it.mrp) : null,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          totalPrice: tot,
          isPriceExcluded: isExcl,
          addedAt: now.toISOString(),
        };
      });

      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO "PendingChallan" ("id", "customerId", "notes", "createdAt", "updatedAt")
          VALUES (${challanId}, ${input.customerId}, ${notesVal}, ${now}, ${now})
        `;
        for (const it of itemsDto) {
          await tx.$executeRaw`
            INSERT INTO "PendingChallanItem" (
              "id", "challanId", "productId", "productName", "productNameGu",
              "variantName", "variantNameGu", "pcs", "mrp",
              "quantity", "unitPrice", "totalPrice", "isPriceExcluded", "addedAt"
            )
            VALUES (
              ${it.id}, ${challanId}, ${it.productId}, ${it.productName}, ${it.productNameGu},
              ${it.variantName}, ${it.variantNameGu}, ${it.pcs}, ${it.mrp},
              ${it.quantity}, ${it.unitPrice}, ${it.totalPrice}, ${it.isPriceExcluded}, ${now}
            )
          `;
        }
      });

      const totalAmount = itemsDto.reduce(
        (sum, it) => (it.isPriceExcluded ? sum : sum + it.totalPrice),
        0
      );
      challanDto = {
        id: challanId,
        customerId: input.customerId,
        notes: notesVal,
        createdAt: now.toISOString(),
        totalAmount,
        items: itemsDto,
      };
    }

    await prisma.activityLog.create({
      data: {
        userEmail: user.email || user.username,
        action: 'SAVE_PENDING_CHALLAN',
        details: {
          challanId: challanDto.id,
          customerId: input.customerId,
          itemCount: input.items.length,
        },
      },
    });

    revalidateBillingData(input.customerId);

    return {
      success: true,
      challan: challanDto,
    };
  } catch (err: any) {
    console.error('Failed to save pending challan:', err);
    return { success: false, error: err?.message || 'Failed to save pending slip.' };
  }
}

/**
 * Deletes an open Pending Challan (e.g. if cancelled by owner).
 */
export async function deletePendingChallan(challanId: string, customerId?: string) {
  const user = await requireAdmin();
  if (!challanId) return { success: false, error: 'Challan ID is required.' };

  try {
    if (isDummyMode()) {
      const store = getDummyStore() as any;
      if (Array.isArray(store.pendingChallans)) {
        store.pendingChallans = store.pendingChallans.filter((c: any) => c.id !== challanId);
      }
      revalidateBillingData(customerId);
      return { success: true };
    }
    if (!process.env.DATABASE_URL?.trim()) {
      return { success: false, error: 'Database is not configured yet.' };
    }

    if ((prisma as any).pendingChallan) {
      await prisma.pendingChallan.deleteMany({
        where: { id: challanId },
      });
    } else {
      await prisma.$executeRaw`
        DELETE FROM "PendingChallan" WHERE "id" = ${challanId}
      `;
    }

    await prisma.activityLog.create({
      data: {
        userEmail: user.email || user.username,
        action: 'DELETE_PENDING_CHALLAN',
        details: { challanId, customerId },
      },
    });

    revalidateBillingData(customerId);
    return { success: true };
  } catch (err: any) {
    console.error('Failed to delete pending challan:', err);
    return { success: false, error: err?.message || 'Failed to delete pending slip.' };
  }
}
