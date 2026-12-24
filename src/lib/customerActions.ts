'use server';

import prisma, { hasPrismaField } from '@/lib/prisma';
import { attachCustomerGuData, attachSingleCustomerGuData } from '@/lib/customerGuHelper';
import { getAllProductsCached } from '@/lib/products';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath, revalidateTag, updateTag, unstable_cache } from 'next/cache';
import { BillStatus } from '@prisma/client';
import { formatDateTimeWithDay, generateAutoBillNumber } from '@/lib/utils';
import type { CustomerSummary } from '@/components/owner/customers/CustomerListClient';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { computeCustomerLedgerTotals, parseBillSettlement, cleanSettlementFromNotes } from '@/lib/ledgerUtils';
import { uploadImageToCloudinaryOrLocal, deleteImageFromCloudinaryOrLocal } from '@/lib/cloudinary';

function revalidateOwnerData(customerId?: string) {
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
    console.error('revalidateOwnerData error:', e);
  }
  if (customerId) {
    revalidatePath(`/owner/customers/${customerId}`);
  }
  revalidatePath('/owner/customers');
  revalidatePath('/owner/billing');
  revalidatePath('/owner/billing/history');
  revalidatePath('/owner');
  revalidatePath('/my-bills', 'layout');
  revalidatePath('/my-bills/[token]', 'page');
}

/**
 * Fetches the freshest customer fields directly from DB via raw SQL.
 * Bypasses all in-memory or route-level caches to ensure Gujarati name & address
 * are never blank when opening edit forms.
 */
export async function getCustomerQuickDetails(customerId: string) {
  try {
    await requireAdmin();
    if (isDummyMode()) {
      const cust = getDummyStore().customers.find((c) => c.id === customerId);
      if (!cust) return { success: false, error: 'Customer not found' };
      return {
        success: true,
        customer: {
          id: cust.id,
          name: cust.name,
          nameGu: cust.nameGu,
          phone: cust.phone,
          address: cust.address,
          addressGu: cust.addressGu,
          gstNumber: cust.gstNumber,
          notes: cust.notes,
        },
      };
    }
    if (!process.env.DATABASE_URL?.trim()) {
      return { success: false, error: 'Database is not configured yet.' };
    }
    const rows: Array<{
      id: string;
      name: string;
      nameGu: string | null;
      phone: string;
      address: string | null;
      addressGu: string | null;
      gstNumber: string | null;
      notes: string | null;
    }> = await prisma.$queryRaw`
      SELECT "id", "name", "nameGu", "phone", "address", "addressGu", "gstNumber", "notes"
      FROM "Customer"
      WHERE "id" = ${customerId}
      LIMIT 1
    `;

    if (rows && rows.length > 0) {
      return { success: true, customer: rows[0] };
    }
    return { success: false, error: 'Customer not found' };
  } catch (err: any) {
    console.error('getCustomerQuickDetails error:', err);
    return { success: false, error: err.message };
  }
}

const fetchCachedCustomerDetail = (customerId: string) =>
  unstable_cache(
    async () => {
      const customer = await prisma.customer.findUnique({
        where: { id: customerId },
        include: {
          bills: {
            include: {
              items: true,
              payments: {
                orderBy: { paymentDate: 'desc' },
              },
            },
            orderBy: { billDate: 'asc' },
          },
          payments: {
            include: {
              bill: {
                select: {
                  billNumber: true,
                },
              },
            },
            orderBy: { paymentDate: 'desc' },
          },
        },
      });

      if (!customer) return null;

      try {
        const billIds = customer.bills.map((b) => b.id);
        const needBillSettledRaw = !hasPrismaField('Bill', 'settledAmount');
        const needBillAttachmentRaw = !hasPrismaField('Bill', 'attachmentUrl');
        const needPrevMetaRaw = billIds.length > 0 && !hasPrismaField('BillItem', 'isPreviousPurchase');
        const needCustGstRaw = !hasPrismaField('Customer', 'gstNumber');

        const [rawBills, rawPrevMeta, rawCustGst, allProducts, synced] = await Promise.all([
          needBillSettledRaw || needBillAttachmentRaw
            ? prisma.$queryRaw<
              Array<{
                id: string;
                status: string;
                settledAmount: any;
                settledAt: Date | null;
                attachmentUrl: string | null;
              }>
            >`
                SELECT "id", "status", "settledAmount", "settledAt", "attachmentUrl"
                FROM "Bill"
                WHERE "customerId" = ${customerId}
              `
            : Promise.resolve([]),
          needPrevMetaRaw
            ? prisma.$queryRawUnsafe<
              Array<{ id: string; isPreviousPurchase: boolean; sourceDate: Date | null }>
            >(
              `SELECT "id", "isPreviousPurchase", "sourceDate" FROM "BillItem" WHERE "billId" = ANY($1::text[]) AND "isPreviousPurchase" = true`,
              billIds
            ).catch(() => [])
            : Promise.resolve([]),
          needCustGstRaw
            ? prisma.$queryRaw<Array<{ gstNumber: string | null }>>`
                SELECT "gstNumber" FROM "Customer" WHERE "id" = ${customerId} LIMIT 1
              `.catch(() => [])
            : Promise.resolve([]),
          getAllProductsCached(),
          attachSingleCustomerGuData(customer),
        ]);

        if (!synced) return null;

        if (rawCustGst?.[0]?.gstNumber !== undefined) {
          (synced as any).gstNumber = rawCustGst[0].gstNumber;
        }

        const rawMap = new Map(rawBills.map((r) => [r.id, r]));
        const prevMetaMap = new Map(
          rawPrevMeta.map((m) => [
            m.id,
            {
              isPreviousPurchase: Boolean(m.isPreviousPurchase),
              sourceDate: m.sourceDate ? new Date(m.sourceDate).toISOString() : null,
            },
          ])
        );

        const prodById = new Map<string, (typeof allProducts)[number]>();
        const prodByName = new Map<string, (typeof allProducts)[number]>();
        for (const p of allProducts) {
          prodById.set(p.id, p);
          if (p.name) prodByName.set(p.name.toLowerCase().trim(), p);
          if (p.nameGu) prodByName.set(p.nameGu.toLowerCase().trim(), p);
        }

        for (const b of synced.bills) {
          const raw = rawMap.get(b.id);
          if (raw) {
            if (raw.settledAmount !== undefined && raw.settledAmount !== null) {
              (b as any).settledAmount = Number(raw.settledAmount);
            }
            if (raw.settledAt !== undefined && raw.settledAt !== null) {
              (b as any).settledAt = raw.settledAt;
            }
            if (raw.attachmentUrl !== undefined && raw.attachmentUrl !== null) {
              (b as any).attachmentUrl = raw.attachmentUrl;
            }
          }
          for (const it of b.items || []) {
            const matchedProd =
              (it.productId ? prodById.get(it.productId) : undefined) ??
              prodByName.get(it.productName.toLowerCase().trim());
            (it as any).productNameGu = matchedProd?.nameGu?.trim() || null;

            let varGu: string | null = null;
            if (matchedProd?.variants && it.variantName) {
              try {
                const rawVars =
                  typeof matchedProd.variants === 'string'
                    ? JSON.parse(matchedProd.variants)
                    : matchedProd.variants;
                if (Array.isArray(rawVars)) {
                  const targetVar = it.variantName.toLowerCase().trim();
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
            (it as any).variantNameGu = varGu;

            const prevMeta = prevMetaMap.get(it.id);
            (it as any).isPreviousPurchase = Boolean(prevMeta?.isPreviousPurchase ?? (it as any).isPreviousPurchase);
            (it as any).sourceDate =
              prevMeta?.sourceDate ??
              ((it as any).sourceDate ? new Date((it as any).sourceDate).toISOString() : null);
          }
        }
        return synced;
      } catch (err) {
        console.error('Failed to sync raw bills:', err);
      }

      const synced = await attachSingleCustomerGuData(customer);
      return synced;
    },
    [`customer-detail-${customerId}`],
    { tags: [`customer-${customerId}`, 'owner-customers'], revalidate: 3600 }
  )();

export async function getCachedCustomerDetail(customerId: string) {
  if (isDummyMode()) {
    const store = getDummyStore();
    const cust = store.customers.find((c) => c.id === customerId);
    if (!cust) return null;
    const custBills = store.bills.filter((b) => b.customer.id === customerId);
    return {
      id: cust.id,
      name: cust.name,
      nameGu: cust.nameGu,
      phone: cust.phone,
      address: cust.address,
      addressGu: cust.addressGu,
      gstNumber: cust.gstNumber,
      notes: cust.notes,
      portalEnabled: cust.portalEnabled,
      portalPinPlain: cust.portalPinPlain,
      portalShareToken: cust.portalShareToken,
      createdAt: cust.createdAt,
      updatedAt: cust.createdAt,
      bills: custBills.map((b) => ({
        id: b.id,
        billNumber: b.billNumber,
        billDate: b.billDate,
        totalAmount: b.totalAmount,
        settledAmount: b.settledAmount,
        status: b.status,
        settledAt: b.settledAt,
        isActive: b.isActive,
        notes: b.notes,
        attachmentUrl: b.attachmentUrl,
        createdAt: b.billDate,
        updatedAt: b.billDate,
        items: b.items,
        payments:
          b.paymentReceived > 0
            ? [
                {
                  id: `dummy-pay-${b.id}`,
                  amount: b.paymentReceived,
                  paymentDate: b.settledAt || b.billDate,
                  paymentMethod: b.paymentMethod,
                  isActive: true,
                  notes: null,
                  createdAt: b.settledAt || b.billDate,
                  updatedAt: b.settledAt || b.billDate,
                },
              ]
            : [],
      })),
      payments: custBills
        .filter((b) => b.paymentReceived > 0)
        .map((b) => ({
          id: `dummy-pay-${b.id}`,
          billId: b.id,
          amount: b.paymentReceived,
          paymentDate: b.settledAt || b.billDate,
          paymentMethod: b.paymentMethod,
          isActive: true,
          notes: null,
          createdAt: b.settledAt || b.billDate,
          updatedAt: b.settledAt || b.billDate,
          bill: { billNumber: b.billNumber },
        })),
    };
  }
  return fetchCachedCustomerDetail(customerId);
}

const fetchCachedCustomersSummary = unstable_cache(
  async (): Promise<CustomerSummary[]> => {
    if (isDummyMode()) {
      return getDummyStore().customers;
    }
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }
    const rawCustomers = await prisma.customer.findMany({
      include: {
        bills: {
          orderBy: { billDate: 'desc' },
        },
        payments: {
          select: {
            id: true,
            billId: true,
            amount: true,
            isActive: true,
            notes: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const syncedRaw = await attachCustomerGuData(rawCustomers);

    const customers: CustomerSummary[] = syncedRaw.map((customer) => {
      const {
        totalDue,
        totalCredit: totalJama,
        totalBilled,
        totalPaid: totalAllPaid,
        pendingBillsCount,
      } = computeCustomerLedgerTotals(customer.bills, customer.payments);

      const mostRecentBill = customer.bills.length > 0 ? customer.bills[0] : null;

      return {
        id: customer.id,
        name: customer.name,
        nameGu: customer.nameGu || null,
        phone: customer.phone,
        address: customer.address,
        addressGu: customer.addressGu || null,
        notes: customer.notes,
        createdAt: customer.createdAt,
        totalDue,
        totalJama,
        totalBilled,
        totalPaid: totalAllPaid,
        totalBillsCount: customer.bills.length,
        pendingBillsCount,
        recentBillDate: mostRecentBill ? mostRecentBill.billDate : null,
        recentBillAmount: mostRecentBill ? Number(mostRecentBill.totalAmount) : null,
      };
    });

    return customers;
  },
  ['owner-customers-summary'],
  {
    tags: ['owner-customers'],
    revalidate: 3600,
  }
);

export async function getCachedCustomersSummary(): Promise<CustomerSummary[]> {
  return fetchCachedCustomersSummary();
}

export interface CreateCustomerInput {
  name: string;
  nameGu?: string;
  phone: string;
  address?: string;
  addressGu?: string;
  gstNumber?: string;
  notes?: string;
  initialDue?: number;
  initialBillNumber?: string;
}

export interface UpdateCustomerInput {
  name: string;
  nameGu?: string;
  phone: string;
  address?: string;
  addressGu?: string;
  gstNumber?: string;
  notes?: string;
}

export interface CreateBillInput {
  customerId: string;
  billNumber?: string;
  totalAmount: number;
  billDate?: string;
  notes?: string;
  attachmentDataUrl?: string;
  entryKind?: 'INVOICE';
}

export interface RecordPaymentInput {
  customerId: string;
  amount: number;
  paymentDate?: string;
  notes?: string;
  billId?: string;
}

// Generate default bill name based on date, day name and time: BILL-DD-MM-YYYY-HH:MM AM/PM-DAY
function generateBillNumber(dateObj: Date = new Date()): string {
  return generateAutoBillNumber(dateObj);
}

export async function createCustomer(data: CreateCustomerInput) {
  const user = await requireAdmin();

  const resolvedName = data.name?.trim() || data.nameGu?.trim() || '';
  if (!resolvedName) {
    return { success: false, error: 'Customer name (English or Gujarati) is required' };
  }

  const cleanPhone = (data.phone || '').replace(/\D/g, '').trim();
  if (!/^\d{10}$/.test(cleanPhone)) {
    return { success: false, error: 'Phone number must be exactly 10 digits.' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    if (store.customers.some((c) => c.phone === cleanPhone)) {
      return { success: false, error: 'A customer with this phone number already exists.' };
    }
    const now = new Date().toISOString();
    const due = data.initialDue && data.initialDue > 0 ? Number(data.initialDue) : 0;
    const created = {
      id: `dummy-cust-${Date.now()}`,
      name: resolvedName,
      nameGu: data.nameGu?.trim() || null,
      phone: cleanPhone,
      address: data.address?.trim() || null,
      addressGu: data.addressGu?.trim() || null,
      gstNumber: data.gstNumber?.trim().toUpperCase() || null,
      notes: data.notes?.trim() || null,
      createdAt: now,
      totalDue: due,
      totalJama: 0,
      totalBilled: due,
      totalPaid: 0,
      totalBillsCount: due > 0 ? 1 : 0,
      pendingBillsCount: due > 0 ? 1 : 0,
      recentBillDate: due > 0 ? now : null,
      recentBillAmount: due > 0 ? due : null,
      portalEnabled: false,
      portalPinPlain: null,
      portalShareToken: null,
    };
    store.customers.unshift(created);
    revalidatePath('/owner/customers');
    revalidatePath('/owner/billing');
    return { success: true, customer: created };
  }

  try {
    const cleanGst = data.gstNumber?.trim().toUpperCase() || null;
    const finalNameGu = data.nameGu?.trim() || null;
    const finalAddressGu = data.addressGu?.trim() || null;
    const hasGuField = hasPrismaField('Customer', 'nameGu');
    const hasGstField = hasPrismaField('Customer', 'gstNumber');

    const customerData: any = {
      name: resolvedName,
      phone: cleanPhone,
      address: data.address?.trim() || null,
      notes: data.notes?.trim() || null,
    };
    if (hasGstField) {
      customerData.gstNumber = cleanGst;
    }
    if (hasGuField) {
      customerData.nameGu = finalNameGu;
      customerData.addressGu = finalAddressGu;
    }

    const hasInitialDue = Boolean(data.initialDue && data.initialDue > 0);
    let createdCustomer: { id: string; name: string; phone: string };

    if (hasInitialDue) {
      const now = new Date();
      const billNum = data.initialBillNumber?.trim() || `Opening (${formatDateTimeWithDay(now)})`;
      createdCustomer = await prisma.customer.create({
        data: {
          ...customerData,
          bills: {
            create: {
              billNumber: billNum,
              billDate: now,
              totalAmount: data.initialDue!,
              status: BillStatus.PENDING,
              notes: 'Opening balance / Initial pending due',
            },
          },
        },
        select: { id: true, name: true, phone: true },
      });
    } else {
      createdCustomer = await prisma.customer.create({
        data: customerData,
        select: { id: true, name: true, phone: true },
      });
    }

    // Only run fallback raw SQL update if the running Prisma client lacked the new schema fields
    if ((!hasGuField && (finalNameGu || finalAddressGu)) || (!hasGstField && cleanGst)) {
      try {
        await prisma.$executeRaw`
          UPDATE "Customer"
          SET "nameGu" = ${finalNameGu},
              "addressGu" = ${finalAddressGu},
              "gstNumber" = ${cleanGst}
          WHERE "id" = ${createdCustomer.id}
        `;
      } catch { }
    }

    // Non-blocking activity log so response returns immediately
    void prisma.activityLog
      .create({
        data: {
          userEmail: user.email || user.username,
          action: 'CREATE_CUSTOMER',
          details: {
            customerId: createdCustomer.id,
            name: createdCustomer.name,
            phone: createdCustomer.phone,
            initialDue: data.initialDue || 0,
          },
        },
      })
      .catch(() => { });

    revalidateOwnerData(createdCustomer.id);
    return { success: true, customerId: createdCustomer.id };
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return { success: false, error: 'A customer with this phone number already exists.' };
    }
    console.error('Error creating customer:', error);
    return { success: false, error: error.message || 'Failed to create customer' };
  }
}

export async function updateCustomer(id: string, data: UpdateCustomerInput) {
  const user = await requireAdmin();

  const resolvedName = data.name?.trim() || data.nameGu?.trim() || '';
  if (!resolvedName) {
    return { success: false, error: 'Customer name (English or Gujarati) is required' };
  }

  const cleanPhone = (data.phone || '').replace(/\D/g, '').trim();
  if (!/^\d{10}$/.test(cleanPhone)) {
    return { success: false, error: 'Phone number must be exactly 10 digits.' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    if (store.customers.some((c) => c.phone === cleanPhone && c.id !== id)) {
      return { success: false, error: 'Another customer with this phone number already exists.' };
    }
    const c = store.customers.find((x) => x.id === id);
    if (!c) return { success: false, error: 'Customer not found.' };
    c.name = resolvedName;
    c.nameGu = data.nameGu?.trim() || null;
    c.phone = cleanPhone;
    c.address = data.address?.trim() || null;
    c.addressGu = data.addressGu?.trim() || null;
    c.gstNumber = data.gstNumber?.trim().toUpperCase() || null;
    c.notes = data.notes?.trim() || null;
    revalidatePath('/owner/customers');
    revalidatePath('/owner/billing');
    return { success: true };
  }

  try {
    // Check if phone collision with other customer
    const phoneExists = await prisma.customer.findFirst({
      where: {
        phone: cleanPhone,
        id: { not: id },
      },
    });

    if (phoneExists) {
      return { success: false, error: 'Another customer with this phone number already exists.' };
    }

    const cleanGst = data.gstNumber?.trim().toUpperCase() || null;
    const customerUpdateData: any = {
      name: resolvedName,
      phone: cleanPhone,
      address: data.address?.trim() || null,
      notes: data.notes?.trim() || null,
    };
    if (hasPrismaField('Customer', 'gstNumber')) {
      customerUpdateData.gstNumber = cleanGst;
    }
    if (hasPrismaField('Customer', 'nameGu')) {
      customerUpdateData.nameGu = data.nameGu?.trim() || null;
      customerUpdateData.addressGu = data.addressGu?.trim() || null;
    }
    const updated = await prisma.customer.update({
      where: { id },
      data: customerUpdateData,
    });

    // Always execute direct raw SQL update for nameGu, addressGu & gstNumber to guarantee 100% database persistence
    const finalNameGu = data.nameGu?.trim() || null;
    const finalAddressGu = data.addressGu?.trim() || null;
    try {
      await prisma.$executeRaw`
        UPDATE "Customer"
        SET "nameGu" = ${finalNameGu},
            "addressGu" = ${finalAddressGu},
            "gstNumber" = ${cleanGst}
        WHERE "id" = ${id}
      `;
    } catch (rawErr) {
      console.error('Direct SQL update for nameGu failed:', rawErr);
    }

    await prisma.activityLog.create({
      data: {
        userEmail: user.email || user.username,
        action: 'UPDATE_CUSTOMER',
        details: { customerId: id, name: updated.name, phone: updated.phone },
      },
    });

    revalidateOwnerData(id);
    return {
      success: true,
      customer: {
        id,
        name: updated.name,
        nameGu: finalNameGu,
        phone: cleanPhone,
        address: updated.address,
        addressGu: finalAddressGu,
        notes: updated.notes,
      },
    };
  } catch (error: any) {
    console.error('Error updating customer:', error);
    return { success: false, error: error.message || 'Failed to update customer' };
  }
}

export async function deleteCustomer(id: string) {
  const user = await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    store.customers = store.customers.filter((c) => c.id !== id);
    revalidatePath('/owner/customers');
    revalidatePath('/owner/billing');
    return { success: true };
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Delete payments
      await tx.payment.deleteMany({
        where: { customerId: id },
      });

      // Mark customer's bills inactive instead of deleting them (onDelete: SetNull preserves archive)
      await tx.bill.updateMany({
        where: { customerId: id },
        data: { isActive: false },
      });

      // Delete customer
      await tx.customer.delete({
        where: { id },
      });

      await tx.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'DELETE_CUSTOMER',
          details: { customerId: id },
        },
      });
    });

    revalidatePath('/owner/customers');
    revalidatePath('/owner');
    return { success: true };
  } catch (error: any) {
    console.error('Error deleting customer:', error);
    return { success: false, error: error.message || 'Failed to delete customer' };
  }
}

// Increase Due Amount by adding a Bill
export async function createBill(data: CreateBillInput) {
  const user = await requireAdmin();

  if (!data.customerId) {
    return { success: false, error: 'Customer ID is required' };
  }

  const amount = Number(data.totalAmount);
  if (isNaN(amount) || amount <= 0) {
    return { success: false, error: 'Total amount must be greater than 0' };
  }

  const billDate = data.billDate ? new Date(data.billDate) : new Date();

  let billNumber = data.billNumber?.trim();
  if (!billNumber) {
    billNumber = generateBillNumber(billDate);
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const cust = store.customers.find((c) => c.id === data.customerId);
    if (!cust) return { success: false, error: 'Customer not found' };
    const newId = `dummy-bill-${Date.now()}`;
    store.bills.unshift({
      entryType: 'BILL',
      id: newId,
      billNumber,
      billDate: billDate.toISOString(),
      isInvoice: false,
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
      totalAmount: amount,
      subtotal: amount,
      previousBalance: cust.totalDue,
      paymentReceived: 0,
      finalBalance: cust.totalDue + amount,
      runningBalance: cust.totalDue + amount,
      settledAmount: 0,
      paymentMethod: 'CASH',
      status: 'PENDING',
      settledAt: null,
      notes: data.notes?.trim() || null,
      attachmentUrl: data.attachmentDataUrl || null,
      itemCount: 0,
      items: [],
    });
    const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
    cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
    cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
    cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
    cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
    cust.totalBillsCount = activeBills.length;
    cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    revalidateOwnerData(cust.id);
    return { success: true, billId: newId, billNumber };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const hasAttachment = Boolean(data.attachmentDataUrl && data.attachmentDataUrl.startsWith('data:image/'));
    const dedupWindowStart = new Date(Date.now() - 25_000);

    const [existingBill, recentDuplicate, cust] = await Promise.all([
      prisma.bill.findUnique({
        where: { billNumber },
        select: { id: true },
      }),
      prisma.bill.findFirst({
        where: {
          customerId: data.customerId,
          totalAmount: amount,
          isActive: true,
          createdAt: { gte: dedupWindowStart },
        },
        select: { id: true, billNumber: true },
      }),
      hasAttachment
        ? prisma.customer.findUnique({
            where: { id: data.customerId },
            select: { name: true },
          })
        : Promise.resolve(null),
    ]);

    // Guard against duplicate submissions from slow network / browser refresh
    if (recentDuplicate) {
      revalidateOwnerData(data.customerId);
      return { success: true, billId: recentDuplicate.id };
    }

    if (existingBill) {
      billNumber = `${billNumber} (${Math.floor(10 + Math.random() * 90)})`;
    }

    let attachmentUrl: string | null = null;
    if (hasAttachment && data.attachmentDataUrl) {
      const match = data.attachmentDataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        const ext = match[1].replace('jpeg', 'jpg').replace('+xml', '') || 'jpg';
        const buffer = Buffer.from(match[2], 'base64');
        const safeCustSlug = (cust?.name || data.customerId)
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 40);
        const baseFolder = process.env.CLOUDINARY_FOLDER || 'GeneralShop';
        attachmentUrl = await uploadImageToCloudinaryOrLocal(
          buffer,
          `${billNumber}.${ext}`,
          `${baseFolder}/bills/${safeCustSlug}`
        );
      }
    }

    const billData: any = {
      customerId: data.customerId,
      billNumber,
      billDate,
      totalAmount: amount,
      status: BillStatus.PENDING,
      notes: data.notes?.trim() || null,
    };
    if (attachmentUrl && hasPrismaField('Bill', 'attachmentUrl')) {
      billData.attachmentUrl = attachmentUrl;
    }

    const bill = await prisma.bill.create({
      data: billData,
    });

    if (attachmentUrl && !hasPrismaField('Bill', 'attachmentUrl')) {
      await prisma.$executeRaw`
        UPDATE "Bill" SET "attachmentUrl" = ${attachmentUrl} WHERE "id" = ${bill.id}
      `;
    }

    void prisma.activityLog
      .create({
        data: {
          userEmail: user.email || user.username,
          action: data.entryKind === 'INVOICE' ? 'CREATE_INVOICE' : 'CREATE_BILL',
          details: {
            billId: bill.id,
            customerId: data.customerId,
            billNumber: bill.billNumber,
            amount,
            ...(attachmentUrl ? { attachmentUrl } : {}),
          },
        },
      })
      .catch(() => {});

    revalidateOwnerData(data.customerId);
    return { success: true, billId: bill.id };
  } catch (error: any) {
    console.error('Error creating bill:', error);
    return { success: false, error: error.message || 'Failed to add bill' };
  }
}

// Update existing Bill
export async function updateBill(data: {
  billId: string;
  billNumber?: string;
  totalAmount: number;
  settledAmount?: number;
  billDate?: string;
  notes?: string;
  attachmentDataUrl?: string;
  removeAttachment?: boolean;
}) {
  const user = await requireAdmin();

  if (!data.billId) {
    return { success: false, error: 'Bill ID is required' };
  }

  const amount = Number(data.totalAmount);
  if (isNaN(amount) || amount <= 0) {
    return { success: false, error: 'Total amount must be greater than 0' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const bill = store.bills.find((b) => b.id === data.billId);
    if (!bill) return { success: false, error: 'Bill not found' };
    bill.billNumber = data.billNumber?.trim() || bill.billNumber;
    bill.totalAmount = amount;
    bill.subtotal = amount;
    if (data.settledAmount !== undefined && !isNaN(Number(data.settledAmount))) {
      bill.settledAmount = Math.max(0, Number(data.settledAmount));
      bill.paymentReceived = bill.settledAmount;
    }
    if (data.billDate) bill.billDate = new Date(data.billDate).toISOString();
    if (data.notes !== undefined) bill.notes = data.notes.trim() || null;
    if (data.removeAttachment) bill.attachmentUrl = null;
    else if (data.attachmentDataUrl) bill.attachmentUrl = data.attachmentDataUrl;
    bill.status = bill.paymentReceived >= bill.totalAmount ? 'PAID' : bill.paymentReceived > 0 ? 'PARTIAL' : 'PENDING';
    bill.finalBalance = bill.previousBalance + bill.totalAmount - bill.paymentReceived;
    const cust = store.customers.find((c) => c.id === bill.customer.id);
    if (cust) {
      const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
      cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
      cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
      cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
      cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
      cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    }
    revalidateOwnerData(bill.customer.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const existing = await prisma.bill.findUnique({
      where: { id: data.billId },
      include: { payments: true },
    });

    if (!existing) {
      return { success: false, error: 'Bill not found' };
    }

    let billNumber = data.billNumber?.trim() || existing.billNumber;
    if (billNumber !== existing.billNumber) {
      const collision = await prisma.bill.findFirst({
        where: {
          billNumber,
          id: { not: data.billId },
        },
      });
      if (collision) {
        billNumber = `${billNumber} (${Math.floor(10 + Math.random() * 90)})`;
      }
    }

    const billDate = data.billDate ? new Date(data.billDate) : existing.billDate;
    const now = new Date();

    let newStatus: BillStatus = existing.status;
    let newNotes = data.notes !== undefined ? (data.notes.trim() || null) : existing.notes;
    let newSettledAmount: number | null = (existing as any).settledAmount !== undefined && (existing as any).settledAmount !== null
      ? Number((existing as any).settledAmount)
      : null;
    let newSettledAt: Date | null = (existing as any).settledAt ? new Date((existing as any).settledAt) : null;

    if (newSettledAmount === null || !newSettledAt) {
      const parsedExisting = parseBillSettlement(
        existing.notes,
        Number(existing.totalAmount),
        existing.status,
        existing.updatedAt || existing.createdAt
      );
      if (newSettledAmount === null) newSettledAmount = parsedExisting.settledAmount;
      if (!newSettledAt) newSettledAt = parsedExisting.settledAt;
    }

    if (data.settledAmount !== undefined) {
      const settled = Number(data.settledAmount);
      const cleanNotes = cleanSettlementFromNotes(newNotes);

      const existingTagMatch = (existing.notes || '').match(/\[SETTLED:[\d.]+:(.+?)\]/);
      const settledTime = newSettledAt ? newSettledAt.toISOString() : (existingTagMatch ? existingTagMatch[1] : now.toISOString());

      if (settled > 0) {
        newStatus = settled >= amount ? BillStatus.PAID : BillStatus.PARTIAL;
        newSettledAmount = settled;
        newSettledAt = new Date(settledTime);
        newNotes = cleanNotes || null;
      } else {
        newStatus = BillStatus.PENDING;
        newSettledAmount = null;
        newSettledAt = null;
        newNotes = cleanNotes || null;
      }
    } else {
      if (newSettledAmount !== null && newSettledAmount > 0) {
        newStatus = newSettledAmount >= amount ? BillStatus.PAID : BillStatus.PARTIAL;
      } else if (existing.status === BillStatus.PAID) {
        newStatus = BillStatus.PAID;
      } else {
        const totalPaid = existing.payments.reduce((sum, p) => sum + Number(p.amount), 0);
        if (totalPaid >= amount) {
          newStatus = BillStatus.PAID;
        } else if (totalPaid > 0) {
          newStatus = BillStatus.PARTIAL;
        } else {
          newStatus = BillStatus.PENDING;
        }
      }
    }

    let previousAttachmentUrl: string | null = (existing as any).attachmentUrl || null;
    if (!previousAttachmentUrl && !hasPrismaField('Bill', 'attachmentUrl')) {
      try {
        const rawRows = await prisma.$queryRaw<Array<{ attachmentUrl: string | null }>>`
          SELECT "attachmentUrl" FROM "Bill" WHERE "id" = ${data.billId} LIMIT 1
        `;
        previousAttachmentUrl = rawRows[0]?.attachmentUrl || null;
      } catch {
        previousAttachmentUrl = null;
      }
    }

    let updatedAttachmentUrl: string | null | undefined = undefined;
    if (data.attachmentDataUrl && data.attachmentDataUrl.startsWith('data:image/')) {
      const match = data.attachmentDataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        const ext = match[1].replace('jpeg', 'jpg').replace('+xml', '') || 'jpg';
        const buffer = Buffer.from(match[2], 'base64');
        const cust = existing.customerId
          ? await prisma.customer.findUnique({
              where: { id: existing.customerId },
              select: { name: true },
            })
          : null;
        const safeCustSlug = (cust?.name || existing.customerId || 'general')
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 40);
        const baseFolder = process.env.CLOUDINARY_FOLDER || 'GeneralShop';
        updatedAttachmentUrl = await uploadImageToCloudinaryOrLocal(
          buffer,
          `${billNumber}.${ext}`,
          `${baseFolder}/bills/${safeCustSlug}`
        );
      }
    } else if (data.removeAttachment) {
      updatedAttachmentUrl = null;
    }

    await prisma.$transaction(
      async (tx) => {
        // Update directly via parameterized SQL to permanently write to PostgreSQL columns
        await tx.$executeRaw`
          UPDATE "Bill"
          SET "billNumber" = ${billNumber},
              "billDate" = ${billDate},
              "totalAmount" = ${amount},
              "settledAmount" = ${newSettledAmount},
              "settledAt" = ${newSettledAt},
              "status" = ${newStatus}::"BillStatus",
              "notes" = ${newNotes},
              "updatedAt" = ${now}
          WHERE "id" = ${data.billId}
        `;

        if (updatedAttachmentUrl !== undefined) {
          await tx.$executeRaw`
            UPDATE "Bill"
            SET "attachmentUrl" = ${updatedAttachmentUrl}
            WHERE "id" = ${data.billId}
          `;
        }

        if (existing.customerId) {
          await recalculateCustomerBillStatuses(tx, existing.customerId);
        }
      },
      { maxWait: 10000, timeout: 25000 }
    );

    if (
      updatedAttachmentUrl !== undefined &&
      previousAttachmentUrl &&
      previousAttachmentUrl !== updatedAttachmentUrl
    ) {
      await deleteImageFromCloudinaryOrLocal(previousAttachmentUrl);
    }

    try {
      await prisma.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'UPDATE_BILL',
          details: { billId: data.billId, billNumber, amount, settledAmount: data.settledAmount },
        },
      });
    } catch (logErr) {
      console.warn('Activity log failed (non-critical):', logErr);
    }

    revalidatePath(`/owner/customers/${existing.customerId}`);
    revalidatePath('/owner/customers');
    revalidatePath('/owner');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating bill:', error);
    return { success: false, error: error.message || 'Failed to update bill' };
  }
}

// Recalculate bill statuses (PENDING, PARTIAL, PAID) across all customer bills
async function recalculateCustomerBillStatuses(tx: any, customerId: string) {
  // Clean up legacy dummy settlement & duplicate billing payments so they never double-count
  await tx.payment.deleteMany({
    where: {
      customerId,
      OR: [
        { notes: { startsWith: 'Cleared bill:' } },
        {
          notes: { startsWith: 'Paid at billing' },
          bill: { settledAmount: { gt: 0 } },
        },
      ],
    },
  });

  // Query raw bills directly from PostgreSQL to guarantee settledAmount and status accuracy
  let rawBillsMap = new Map<string, any>();
  try {
    const rawBills: any[] = await tx.$queryRaw`
      SELECT "id", "status", "settledAmount", "settledAt", "previousBalance", "finalBalance"
      FROM "Bill"
      WHERE "customerId" = ${customerId} AND "isActive" = true
    `;
    rawBillsMap = new Map(rawBills.map((r: any) => [r.id, r]));
  } catch (rawErr) {
    console.warn('Could not query raw bills in recalculateCustomerBillStatuses:', rawErr);
  }

  const bills = await tx.bill.findMany({
    where: { customerId, isActive: true, totalAmount: { gt: 0 } },
    include: {
      payments: {
        where: { isActive: true },
      },
    },
    orderBy: { billDate: 'asc' },
  });

  for (const bill of bills) {
    const billAmount = Number(bill.totalAmount);
    const raw = rawBillsMap.get(bill.id);

    let settledAmount: number | null = null;
    if (raw && raw.settledAmount !== undefined && raw.settledAmount !== null) {
      settledAmount = Number(raw.settledAmount);
    } else if ((bill as any).settledAmount !== undefined && (bill as any).settledAmount !== null) {
      settledAmount = Number((bill as any).settledAmount);
    }

    const currentStatus = (raw && raw.status) || bill.status;

    // If bill was already marked PAID in DB, keep its settled amount as billAmount
    if (settledAmount === null && currentStatus === 'PAID') {
      settledAmount = billAmount;
    }

    if (settledAmount === null) {
      const parsed = parseBillSettlement(bill.notes, billAmount, currentStatus);
      settledAmount = parsed.settledAmount;
    }

    let newStatus: BillStatus = BillStatus.PENDING;
    const prevBal = Number(raw?.previousBalance ?? (bill as any).previousBalance ?? 0);
    const storedFinal =
      raw?.finalBalance !== undefined && raw?.finalBalance !== null
        ? Number(raw.finalBalance)
        : null;
    const hasRemainingCustomerDueAtBill =
      (storedFinal !== null && storedFinal > 0) ||
      (settledAmount !== null && prevBal + billAmount - settledAmount > 0);

    if (settledAmount !== null) {
      if (settledAmount >= billAmount && !hasRemainingCustomerDueAtBill) {
        newStatus = BillStatus.PAID;
      } else if (settledAmount > 0) {
        newStatus = BillStatus.PARTIAL;
      } else {
        newStatus = BillStatus.PENDING;
      }
    } else {
      // Check if specific payments were made specifically for this bill
      const billPayments = (bill.payments || []).filter(
        (p: any) =>
          !p.notes ||
          (!p.notes.startsWith('Cleared bill:') && !p.notes.startsWith('Paid at billing'))
      );
      const totalPaidForBill = billPayments.reduce((sum: number, p: any) => sum + Number(p.amount), 0);

      if (billAmount === 0 || (totalPaidForBill >= billAmount && !hasRemainingCustomerDueAtBill) || (currentStatus === 'PAID' && !hasRemainingCustomerDueAtBill)) {
        newStatus = BillStatus.PAID;
      } else if (totalPaidForBill > 0) {
        newStatus = BillStatus.PARTIAL;
      } else {
        // GENERAL ADVANCE PAYMENTS DO NOT AUTO-SETTLE THIS BILL!
        newStatus = BillStatus.PENDING;
      }
    }

    // A bill that is already PAID (with no remaining due) must never be changed back to PENDING!
    if (currentStatus === 'PAID' && newStatus === 'PENDING') {
      newStatus = hasRemainingCustomerDueAtBill ? BillStatus.PARTIAL : BillStatus.PAID;
    }

    if (bill.status !== newStatus) {
      await tx.$executeRaw`
        UPDATE "Bill"
        SET "status" = ${newStatus}::"BillStatus",
            "finalBalance" = CASE
              WHEN ${newStatus} = 'PAID' AND COALESCE("finalBalance", 0) <= 0 THEN 0
              ELSE "finalBalance"
            END
        WHERE "id" = ${bill.id}
      `;
    }
  }
}

// Decrease Due Amount by recording a single Payment transaction
export async function recordPayment(data: RecordPaymentInput) {
  const user = await requireAdmin();

  if (!data.customerId) {
    return { success: false, error: 'Customer ID is required' };
  }

  const paymentAmount = Number(data.amount);
  if (isNaN(paymentAmount) || paymentAmount <= 0) {
    return { success: false, error: 'Payment amount must be greater than 0' };
  }

  const paymentDate = data.paymentDate ? new Date(data.paymentDate) : new Date();

  if (isDummyMode()) {
    const store = getDummyStore();
    const cust = store.customers.find((c) => c.id === data.customerId);
    if (!cust) return { success: false, error: 'Customer not found' };
    if (data.billId && data.billId !== 'auto') {
      const targetBill = store.bills.find((b) => b.id === data.billId && b.customer.id === cust.id);
      if (targetBill) {
        targetBill.paymentReceived += paymentAmount;
        targetBill.settledAmount = targetBill.paymentReceived;
        targetBill.settledAt = paymentDate.toISOString();
        targetBill.finalBalance = targetBill.previousBalance + targetBill.totalAmount - targetBill.paymentReceived;
        targetBill.status =
          targetBill.paymentReceived >= targetBill.totalAmount
            ? 'PAID'
            : targetBill.paymentReceived > 0
              ? 'PARTIAL'
              : 'PENDING';
      }
    } else {
      let remaining = paymentAmount;
      const pendingBills = store.bills
        .filter((b) => b.customer.id === cust.id && b.isActive !== false && b.status !== 'PAID')
        .sort((a, b) => new Date(a.billDate).getTime() - new Date(b.billDate).getTime());
      for (const b of pendingBills) {
        if (remaining <= 0) break;
        const due = Math.max(0, b.totalAmount - b.paymentReceived);
        const applied = Math.min(due, remaining);
        b.paymentReceived += applied;
        b.settledAmount = b.paymentReceived;
        b.settledAt = paymentDate.toISOString();
        b.finalBalance = b.previousBalance + b.totalAmount - b.paymentReceived;
        b.status = b.paymentReceived >= b.totalAmount ? 'PAID' : b.paymentReceived > 0 ? 'PARTIAL' : 'PENDING';
        remaining -= applied;
      }
      if (remaining > 0) {
        store.bills.unshift({
          entryType: 'BILL',
          id: `dummy-pay-bill-${Date.now()}`,
          billNumber: `General Account (${generateBillNumber(paymentDate)})`,
          billDate: paymentDate.toISOString(),
          isInvoice: false,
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
          totalAmount: 0,
          subtotal: 0,
          previousBalance: cust.totalDue,
          paymentReceived: remaining,
          finalBalance: Math.max(0, cust.totalDue - remaining),
          runningBalance: Math.max(0, cust.totalDue - remaining),
          settledAmount: remaining,
          paymentMethod: 'CASH',
          status: 'PAID',
          settledAt: paymentDate.toISOString(),
          notes: data.notes?.trim() || 'Customer General Account Payment',
          attachmentUrl: null,
          itemCount: 0,
          items: [],
        });
      }
    }
    const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
    cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
    cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
    cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
    cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
    cust.totalBillsCount = activeBills.length;
    cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    revalidateOwnerData(cust.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    let createdPaymentId: string | null = null;

    await prisma.$transaction(
      async (tx) => {
        let targetBillId = data.billId && data.billId !== 'auto' ? data.billId : null;

        if (!targetBillId) {
          // General Account Payment: Find or create a 0-amount General Account bill
          let generalBill = await tx.bill.findFirst({
            where: { customerId: data.customerId, totalAmount: 0 },
          });

          if (!generalBill) {
            generalBill = await tx.bill.create({
              data: {
                customerId: data.customerId,
                billNumber: `General Account (${generateBillNumber(paymentDate)})`,
                billDate: paymentDate,
                totalAmount: 0,
                status: BillStatus.PAID,
                notes: 'Customer General Account',
              },
            });
          }
          targetBillId = generalBill.id;
        }

        // Record EXACTLY ONE Payment Transaction
        const payment = await tx.payment.create({
          data: {
            customerId: data.customerId,
            billId: targetBillId,
            amount: paymentAmount,
            paymentDate,
            notes: data.notes?.trim() || null,
          },
        });
        createdPaymentId = payment.id;

        // Recalculate all bill statuses (FIFO)
        await recalculateCustomerBillStatuses(tx, data.customerId);
      },
      { maxWait: 10000, timeout: 25000 }
    );

    try {
      await prisma.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'RECORD_PAYMENT',
          details: {
            paymentId: createdPaymentId,
            customerId: data.customerId,
            amount: paymentAmount,
          },
        },
      });
    } catch (logErr) {
      console.warn('Activity log failed (non-critical):', logErr);
    }

    revalidatePath(`/owner/customers/${data.customerId}`);
    revalidatePath('/owner/customers');
    revalidatePath('/owner');
    return { success: true };
  } catch (error: any) {
    console.error('Error recording payment:', error);
    return { success: false, error: error.message || 'Failed to record payment' };
  }
}

// Edit existing Payment Transaction
export async function updatePayment(data: {
  paymentId: string;
  amount: number;
  paymentDate?: string;
  notes?: string;
}) {
  const user = await requireAdmin();

  if (!data.paymentId) {
    return { success: false, error: 'Payment ID is required' };
  }

  const paymentAmount = Number(data.amount);
  if (isNaN(paymentAmount) || paymentAmount <= 0) {
    return { success: false, error: 'Payment amount must be greater than 0' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const billId = data.paymentId.replace(/^dummy-pay-/, '');
    const bill = store.bills.find((b) => b.id === billId);
    if (!bill) return { success: false, error: 'Payment record not found' };
    bill.paymentReceived = paymentAmount;
    bill.settledAmount = paymentAmount;
    if (data.paymentDate) bill.settledAt = new Date(data.paymentDate).toISOString();
    if (data.notes !== undefined) bill.notes = data.notes.trim() || null;
    bill.finalBalance = bill.previousBalance + bill.totalAmount - bill.paymentReceived;
    bill.status = bill.paymentReceived >= bill.totalAmount ? 'PAID' : bill.paymentReceived > 0 ? 'PARTIAL' : 'PENDING';
    const cust = store.customers.find((c) => c.id === bill.customer.id);
    if (cust) {
      const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
      cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
      cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
      cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
      cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
      cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    }
    revalidateOwnerData(bill.customer.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const existing = await prisma.payment.findUnique({
      where: { id: data.paymentId },
    });

    if (!existing) {
      return { success: false, error: 'Payment record not found' };
    }

    const paymentDate = data.paymentDate ? new Date(data.paymentDate) : existing.paymentDate;

    await prisma.$transaction(
      async (tx) => {
        // Update directly via parameterized SQL to permanently write to PostgreSQL columns
        await tx.$executeRaw`
          UPDATE "Payment"
          SET "amount" = ${paymentAmount},
              "paymentDate" = ${paymentDate},
              "notes" = ${data.notes !== undefined ? (data.notes.trim() || null) : existing.notes},
              "updatedAt" = ${new Date()}
          WHERE "id" = ${data.paymentId}
        `;

        // Recalculate bill statuses across customer account
        if (existing.customerId) {
          await recalculateCustomerBillStatuses(tx, existing.customerId);
        }
      },
      { maxWait: 10000, timeout: 25000 }
    );

    try {
      await prisma.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'UPDATE_PAYMENT',
          details: { paymentId: data.paymentId, amount: paymentAmount },
        },
      });
    } catch (logErr) {
      console.warn('Activity log failed (non-critical):', logErr);
    }

    revalidatePath(`/owner/customers/${existing.customerId}`);
    revalidatePath('/owner/customers');
    revalidatePath('/owner');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating payment:', error);
    return { success: false, error: error.message || 'Failed to update payment' };
  }
}

// Tick / Pay Option: Directly record payment or settle on the Bill itself (never creates a separate PAY entry)
export async function clearBillDirectly(billId: string, paidAmount?: number) {
  const user = await requireAdmin();

  if (!billId) {
    return { success: false, error: 'Bill ID is required' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const bill = store.bills.find((b) => b.id === billId);
    if (!bill) return { success: false, error: 'Bill not found' };
    const incremental =
      paidAmount !== undefined && !isNaN(paidAmount) && paidAmount > 0
        ? Number(paidAmount)
        : Math.max(0, bill.totalAmount - bill.paymentReceived);
    bill.paymentReceived += incremental;
    bill.settledAmount = bill.paymentReceived;
    bill.settledAt = new Date().toISOString();
    bill.finalBalance = bill.previousBalance + bill.totalAmount - bill.paymentReceived;
    bill.status =
      bill.finalBalance <= 0 && bill.paymentReceived >= bill.totalAmount
        ? 'PAID'
        : bill.paymentReceived > 0
          ? 'PARTIAL'
          : 'PENDING';
    if (bill.paymentReceived >= bill.totalAmount) bill.status = 'PAID';
    const cust = store.customers.find((c) => c.id === bill.customer.id);
    if (cust) {
      const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
      cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
      cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
      cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
      cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
      cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    }
    revalidateOwnerData(bill.customer.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
    });

    if (!bill) {
      return { success: false, error: 'Bill not found' };
    }

    const now = new Date();
    const cleanNotes = cleanSettlementFromNotes(bill.notes);
    const newNotes = cleanNotes || null;

    const billAmount = Number(bill.totalAmount || 0);
    const prevBal = Number(bill.previousBalance || 0);
    const existingPaid = Math.max(
      Number(bill.paymentReceived || 0),
      Number((bill as any).settledAmount || 0)
    );
    const incrementalPaid =
      paidAmount !== undefined && !isNaN(paidAmount) && paidAmount > 0
        ? Number(paidAmount)
        : Math.max(0, billAmount - existingPaid);

    const newTotalPaid = existingPaid + incrementalPaid;
    const newFinalBalance = prevBal + billAmount - newTotalPaid;
    const newStatus: BillStatus =
      newFinalBalance <= 0
        ? BillStatus.PAID
        : newTotalPaid > 0
          ? BillStatus.PARTIAL
          : BillStatus.PENDING;

    await prisma.$transaction(
      async (tx) => {
        // 1. Directly update THIS bill's paymentReceived, settledAmount, finalBalance, settledAt, and status
        //    (so Bill History, Customer Ledger, and Customer Access Portal show everything in 1 row)
        await tx.$executeRaw`
          UPDATE "Bill"
          SET "status" = ${newStatus}::"BillStatus",
              "paymentReceived" = ${newTotalPaid},
              "settledAmount" = ${newTotalPaid},
              "finalBalance" = ${newFinalBalance},
              "settledAt" = ${now},
              "notes" = ${newNotes}
          WHERE "id" = ${billId}
        `;

        // 2. Remove any legacy dummy "Cleared bill:" payment entries for this bill so there are NEVER duplicate entries
        await tx.payment.deleteMany({
          where: {
            billId: bill.id,
            notes: { startsWith: 'Cleared bill:' },
          },
        });

        // 3. Recalculate remaining pending bills FIFO with available payments
        if (bill.customerId) {
          await recalculateCustomerBillStatuses(tx, bill.customerId);
        }
      },
      { maxWait: 10000, timeout: 25000 }
    );

    // 4. Log activity outside the transaction so audit log issues never fail the bill clearance
    try {
      await prisma.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'CLEAR_BILL_DIRECTLY',
          details: {
            billId: bill.id,
            customerId: bill.customerId,
            billNumber: bill.billNumber,
            totalAmount: billAmount,
            paidAmount: incrementalPaid,
            newTotalPaid,
            newFinalBalance,
          },
        },
      });
    } catch (logErr) {
      console.warn('Activity log failed (non-critical):', logErr);
    }

    revalidatePath(`/owner/customers/${bill.customerId}`);
    revalidatePath('/owner/customers');
    revalidatePath('/owner/billing/history');
    revalidatePath('/owner');
    revalidatePath('/my-bills', 'layout');
    revalidatePath('/my-bills/[token]', 'page');
    return { success: true };
  } catch (error: any) {
    console.error('Error clearing bill:', error);
    return { success: false, error: error.message || 'Failed to clear bill' };
  }
}

// Permanently delete Bill & its linked items/payments/transactions (use toggleBillActiveAction for soft deactivate)
export async function deleteBill(billId: string) {
  const user = await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const idx = store.bills.findIndex((b) => b.id === billId);
    if (idx === -1) return { success: false, error: 'Bill not found' };
    const customerId = store.bills[idx].customer.id;
    store.bills.splice(idx, 1);
    const cust = store.customers.find((c) => c.id === customerId);
    if (cust) {
      const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
      cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
      cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
      cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
      cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
      cust.totalBillsCount = activeBills.length;
      cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    }
    revalidateOwnerData(customerId);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
    });

    if (!bill) {
      return { success: false, error: 'Bill not found' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.customerTransaction.deleteMany({
        where: { billId },
      });
      await tx.payment.deleteMany({
        where: { billId },
      });
      await tx.billItem.deleteMany({
        where: { billId },
      });
      await tx.bill.deleteMany({
        where: { id: billId },
      });

      if (bill.customerId) {
        await recalculateCustomerBillStatuses(tx, bill.customerId);
      }

      await tx.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'DELETE_BILL',
          details: { billId, billNumber: bill.billNumber, customerId: bill.customerId },
        },
      });
    });

    const attachmentUrl = (bill as { attachmentUrl?: string | null }).attachmentUrl;
    if (attachmentUrl) {
      void deleteImageFromCloudinaryOrLocal(attachmentUrl).catch(() => {});
    }

    if (bill.customerId) {
      revalidateOwnerData(bill.customerId);
    } else {
      revalidateOwnerData();
    }
    return { success: true };
  } catch (error: any) {
    console.error('Error deleting bill:', error);
    return { success: false, error: error.message || 'Failed to delete bill' };
  }
}

// Toggle Bill Active / Deactive status
export async function toggleBillActiveAction(billId: string, isActive: boolean) {
  const user = await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const bill = store.bills.find((b) => b.id === billId);
    if (!bill) return { success: false, error: 'Bill not found' };
    bill.isActive = isActive;
    const cust = store.customers.find((c) => c.id === bill.customer.id);
    if (cust) {
      const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
      cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
      cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
      cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
      cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
      cust.totalBillsCount = activeBills.length;
      cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    }
    revalidateOwnerData(bill.customer.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
    });

    if (!bill) {
      return { success: false, error: 'Bill not found' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.bill.update({
        where: { id: billId },
        data: { isActive },
      });

      if (bill.customerId) {
        await recalculateCustomerBillStatuses(tx, bill.customerId);
      }

      await tx.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: isActive ? 'RESTORE_BILL' : 'DEACTIVATE_BILL',
          details: { billId, billNumber: bill.billNumber, customerId: bill.customerId, isActive },
        },
      });
    });

    if (bill.customerId) {
      revalidateOwnerData(bill.customerId);
    }
    return { success: true };
  } catch (error: any) {
    console.error('Error toggling bill status:', error);
    return { success: false, error: error.message || 'Failed to update bill status' };
  }
}

// Toggle Payment Active / Deactive status
export async function togglePaymentActiveAction(paymentId: string, isActive: boolean) {
  const user = await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const billId = paymentId.replace(/^dummy-pay-/, '');
    const bill = store.bills.find((b) => b.id === billId);
    if (!bill) return { success: false, error: 'Payment record not found' };
    if (!isActive) {
      bill.paymentReceived = 0;
      bill.settledAmount = 0;
      bill.status = 'PENDING';
    }
    revalidateOwnerData(bill.customer.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      return { success: false, error: 'Payment record not found' };
    }

    const customerId = payment.customerId;

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: paymentId },
        data: { isActive },
      });

      await recalculateCustomerBillStatuses(tx, customerId);

      await tx.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: isActive ? 'RESTORE_PAYMENT' : 'DEACTIVATE_PAYMENT',
          details: { paymentId, customerId, amount: Number(payment.amount), isActive },
        },
      });
    });

    revalidateOwnerData(customerId);
    return { success: true };
  } catch (error: any) {
    console.error('Error toggling payment status:', error);
    return { success: false, error: error.message || 'Failed to update payment status' };
  }
}

export async function deletePayment(paymentId: string) {
  const user = await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const billId = paymentId.replace(/^dummy-pay-/, '');
    const bill = store.bills.find((b) => b.id === billId);
    if (!bill) return { success: false, error: 'Payment record not found' };
    bill.paymentReceived = 0;
    bill.settledAmount = 0;
    bill.settledAt = null;
    bill.status = 'PENDING';
    const cust = store.customers.find((c) => c.id === bill.customer.id);
    if (cust) {
      const activeBills = store.bills.filter((b) => b.customer.id === cust.id && b.isActive !== false);
      cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
      cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
      cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
      cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
      cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
    }
    revalidateOwnerData(bill.customer.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      return { success: false, error: 'Payment record not found' };
    }

    const customerId = payment.customerId;

    await prisma.$transaction(async (tx) => {
      await tx.customerTransaction.deleteMany({
        where: { paymentId },
      });
      await tx.payment.deleteMany({
        where: { id: paymentId },
      });

      await recalculateCustomerBillStatuses(tx, customerId);

      await tx.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'DELETE_PAYMENT',
          details: { paymentId, customerId, amount: Number(payment.amount) },
        },
      });
    });

    revalidateOwnerData(customerId);
    return { success: true };
  } catch (error: any) {
    console.error('Error deleting payment:', error);
    return { success: false, error: error.message || 'Failed to delete payment' };
  }
}

export async function bulkDeleteEntries(
  entries: Array<{ id: string; entryType: 'BILL' | 'PAYMENT' }>
) {
  const user = await requireAdmin();
  if (!entries || entries.length === 0) {
    return { success: false, error: 'No entries selected' };
  }

  const billIds = Array.from(new Set(entries.filter((e) => e.entryType === 'BILL').map((e) => e.id)));
  const paymentIds = Array.from(new Set(entries.filter((e) => e.entryType === 'PAYMENT').map((e) => e.id)));

  if (isDummyMode()) {
    const store = getDummyStore();
    const affected = new Set<string>();
    for (const id of billIds) {
      const idx = store.bills.findIndex((b) => b.id === id);
      if (idx !== -1) {
        affected.add(store.bills[idx].customer.id);
        store.bills.splice(idx, 1);
      }
    }
    for (const pid of paymentIds) {
      const bid = pid.replace(/^dummy-pay-/, '');
      const bill = store.bills.find((b) => b.id === bid);
      if (bill) {
        affected.add(bill.customer.id);
        bill.paymentReceived = 0;
        bill.settledAmount = 0;
        bill.settledAt = null;
        bill.status = 'PENDING';
      }
    }
    for (const cid of affected) {
      const cust = store.customers.find((c) => c.id === cid);
      if (cust) {
        const activeBills = store.bills.filter((b) => b.customer.id === cid && b.isActive !== false);
        cust.totalBilled = activeBills.reduce((s, b) => s + b.totalAmount, 0);
        cust.totalPaid = activeBills.reduce((s, b) => s + b.paymentReceived, 0);
        cust.totalDue = Math.max(0, cust.totalBilled - cust.totalPaid);
        cust.totalJama = Math.max(0, cust.totalPaid - cust.totalBilled);
        cust.totalBillsCount = activeBills.length;
        cust.pendingBillsCount = activeBills.filter((b) => b.status !== 'PAID').length;
      }
      revalidateOwnerData(cid);
    }
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const [bills, payments] = await Promise.all([
      billIds.length > 0
        ? prisma.bill.findMany({ where: { id: { in: billIds } }, select: { id: true, customerId: true } })
        : Promise.resolve([]),
      paymentIds.length > 0
        ? prisma.payment.findMany({ where: { id: { in: paymentIds } }, select: { id: true, customerId: true } })
        : Promise.resolve([]),
    ]);

    const affectedCustomerIds = Array.from(
      new Set([
        ...bills.map((b) => b.customerId).filter((id): id is string => Boolean(id)),
        ...payments.map((p) => p.customerId).filter((id): id is string => Boolean(id)),
      ])
    );

    await prisma.$transaction(
      async (tx) => {
        if (billIds.length > 0) {
          await tx.customerTransaction.deleteMany({ where: { billId: { in: billIds } } });
          await tx.payment.deleteMany({ where: { billId: { in: billIds } } });
          await tx.billItem.deleteMany({ where: { billId: { in: billIds } } });
          await tx.bill.deleteMany({ where: { id: { in: billIds } } });
        }
        if (paymentIds.length > 0) {
          await tx.customerTransaction.deleteMany({ where: { paymentId: { in: paymentIds } } });
          await tx.payment.deleteMany({ where: { id: { in: paymentIds } } });
        }
        for (const cid of affectedCustomerIds) {
          await recalculateCustomerBillStatuses(tx, cid);
        }
        await tx.activityLog.create({
          data: {
            userEmail: user.email || user.username,
            action: 'BULK_DELETE_ENTRIES',
            details: { billCount: billIds.length, paymentCount: paymentIds.length, affectedCustomerIds },
          },
        });
      },
      { maxWait: 10000, timeout: 25000 }
    );

    if (affectedCustomerIds.length > 0) {
      for (const cid of affectedCustomerIds) {
        revalidateOwnerData(cid);
      }
    } else {
      revalidateOwnerData();
    }

    return { success: true, deletedCount: billIds.length + paymentIds.length };
  } catch (error: any) {
    console.error('Error bulk deleting entries:', error);
    return { success: false, error: error.message || 'Failed to delete selected entries' };
  }
}
