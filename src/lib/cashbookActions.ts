'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { revalidatePath, updateTag } from 'next/cache';
import { randomUUID } from 'crypto';
import {
  extractExplicitBillSettledAmount,
  isRedundantSettlementPayment,
} from '@/lib/ledgerUtils';
import { getOwnerDashboardMetrics } from '@/lib/dashboardMetrics';
import {
  uploadImageToCloudinaryOrLocal,
  deleteImageFromCloudinaryOrLocal,
} from '@/lib/cloudinary';
import { generateAutoBillNumber } from '@/lib/utils';

export interface CashbookUnifiedRow {
  id: string;
  rawId: string;
  source: 'CASHBOOK' | 'CUSTOMER_PAYMENT' | 'BILL_SETTLEMENT';
  entryType: 'IN' | 'OUT';
  category: string;
  amount: number;
  paymentMethod: string;
  partyName: string;
  partyPhone: string | null;
  customerId: string | null;
  refNumber: string;
  notes: string | null;
  attachmentUrl: string | null;
  entryDate: string;
  isActive: boolean;
}

export interface CashbookSummaryData {
  entries: CashbookUnifiedRow[];
  totalMarketDue: number;
}

let cashbookTableReady = false;

async function ensureCashbookTable(): Promise<void> {
  if (cashbookTableReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CashbookEntry" (
      "id" TEXT NOT NULL,
      "entryType" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "amount" DECIMAL(12,2) NOT NULL,
      "paymentMethod" TEXT NOT NULL DEFAULT 'CASH',
      "partyName" TEXT,
      "notes" TEXT,
      "attachmentUrl" TEXT,
      "entryDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "CashbookEntry_pkey" PRIMARY KEY ("id")
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CashbookEntry_isActive_entryDate_idx"
    ON "CashbookEntry"("isActive", "entryDate" DESC);
  `);
  cashbookTableReady = true;
}

export async function getCashbookDataAction(): Promise<CashbookSummaryData> {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    const extraEntries: CashbookUnifiedRow[] = Array.isArray((store as any).cashbookEntries)
      ? (store as any).cashbookEntries
      : [];
    const billEntries: CashbookUnifiedRow[] = store.bills
      .filter((b) => b.paymentReceived > 0 && b.isActive !== false)
      .map((b) => ({
        id: `bill_${b.id}`,
        rawId: b.id,
        source: 'BILL_SETTLEMENT' as const,
        entryType: 'IN' as const,
        category: 'Bill Payment',
        amount: Number(b.paymentReceived || 0),
        paymentMethod: b.paymentMethod || 'CASH',
        partyName: b.customer?.name || 'Customer',
        partyPhone: b.customer?.phone || null,
        customerId: b.customer?.id || null,
        refNumber: b.billNumber,
        notes: b.notes || null,
        attachmentUrl: b.attachmentUrl || null,
        entryDate: b.billDate,
        isActive: true,
      }));
    const metrics = await getOwnerDashboardMetrics();
    const entries = [...extraEntries, ...billEntries].sort(
      (a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime()
    );
    return {
      entries,
      totalMarketDue: metrics.totalOutstanding,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { entries: [], totalMarketDue: 0 };
  }
  await ensureCashbookTable();

  const [cashbookRows, payments, bills, dashboardMetrics] = await Promise.all([
    prisma.$queryRawUnsafe<
      Array<{
        id: string;
        entryType: string;
        category: string;
        amount: any;
        paymentMethod: string | null;
        partyName: string | null;
        notes: string | null;
        attachmentUrl: string | null;
        entryDate: Date;
        isActive: boolean;
      }>
    >(
      `SELECT "id", "entryType", "category", "amount", "paymentMethod", "partyName", "notes", "attachmentUrl", "entryDate", "isActive"
       FROM "CashbookEntry"
       ORDER BY "entryDate" DESC
       LIMIT 500`
    ),
    prisma.payment.findMany({
      where: { isActive: true, amount: { gt: 0 } },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        bill: {
          select: {
            id: true,
            billNumber: true,
            totalAmount: true,
            settledAmount: true,
            status: true,
            notes: true,
          },
        },
      },
      orderBy: { paymentDate: 'desc' },
      take: 400,
    }),
    prisma.bill.findMany({
      where: { isActive: true, totalAmount: { gt: 0 } },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { billDate: 'desc' },
      take: 400,
    }),
    getOwnerDashboardMetrics(),
  ]);

  const billInfoMap = new Map<string, { directSettled: number | null; status?: string }>();
  for (const b of bills) {
    billInfoMap.set(b.id, {
      directSettled: extractExplicitBillSettledAmount(b),
      status: b.status,
    });
  }

  const unified: CashbookUnifiedRow[] = [];

  // 1. Manual Cashbook entries (Purchases, Expenses, Other Income)
  for (const row of cashbookRows) {
    const dt = new Date(row.entryDate);
    unified.push({
      id: `cb-${row.id}`,
      rawId: row.id,
      source: 'CASHBOOK',
      entryType: row.entryType === 'IN' ? 'IN' : 'OUT',
      category: row.category || (row.entryType === 'IN' ? 'Other Income' : 'Stock Purchase'),
      amount: Number(row.amount || 0),
      paymentMethod: row.paymentMethod || 'CASH',
      partyName: row.partyName?.trim() || (row.entryType === 'IN' ? 'Other Income' : 'Shop / Supplier'),
      partyPhone: null,
      customerId: null,
      refNumber:
        row.entryType === 'IN'
          ? generateAutoBillNumber(dt, 'CASH_IN')
          : generateAutoBillNumber(dt, 'EXPENSE'),
      notes: row.notes || null,
      attachmentUrl: row.attachmentUrl || null,
      entryDate: dt.toISOString(),
      isActive: row.isActive !== false,
    });
  }

  // 2. Customer Payments (excluding redundant settlement duplicates)
  for (const p of payments) {
    if (isRedundantSettlementPayment(p, billInfoMap)) continue;
    const dt = new Date(p.paymentDate);
    unified.push({
      id: `pay-${p.id}`,
      rawId: p.id,
      source: 'CUSTOMER_PAYMENT',
      entryType: 'IN',
      category: 'Customer Payment',
      amount: Number(p.amount || 0),
      paymentMethod: p.paymentMethod || 'CASH',
      partyName: p.customer?.name || 'Customer',
      partyPhone: p.customer?.phone || null,
      customerId: p.customer?.id || null,
      refNumber: generateAutoBillNumber(dt, 'PAYMENT'),
      notes: p.notes || null,
      attachmentUrl: null,
      entryDate: dt.toISOString(),
      isActive: true,
    });
  }

  // 3. Direct Bill Settlements (settled directly without standalone Payment)
  for (const b of bills) {
    const direct = extractExplicitBillSettledAmount(b) ?? 0;
    if (direct <= 0) continue;
    const dt = b.settledAt ? new Date(b.settledAt) : new Date(b.billDate);
    unified.push({
      id: `billsettle-${b.id}`,
      rawId: b.id,
      source: 'BILL_SETTLEMENT',
      entryType: 'IN',
      category: 'Bill Settled',
      amount: direct,
      paymentMethod: b.paymentMethod || 'CASH',
      partyName: b.customer?.name || 'Customer',
      partyPhone: b.customer?.phone || null,
      customerId: b.customer?.id || null,
      refNumber: b.billNumber,
      notes: b.notes || null,
      attachmentUrl: null,
      entryDate: dt.toISOString(),
      isActive: true,
    });
  }

  unified.sort(
    (a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime()
  );

  return {
    entries: unified,
    totalMarketDue: dashboardMetrics.totalOutstanding,
  };
}

export async function createCashbookEntryAction(input: {
  entryType: 'IN' | 'OUT';
  category: string;
  amount: number;
  paymentMethod: string;
  partyName?: string;
  notes?: string;
  entryDate?: string;
  attachmentDataUrl?: string;
}): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, error: 'Please enter a valid amount greater than 0.' };
  }

  const dt = input.entryDate ? new Date(input.entryDate) : new Date();
  const validDt = isNaN(dt.getTime()) ? new Date() : dt;

  if (isDummyMode()) {
    const store = getDummyStore() as any;
    if (!Array.isArray(store.cashbookEntries)) store.cashbookEntries = [];
    const id = randomUUID();
    store.cashbookEntries.unshift({
      id: `cb_${id}`,
      rawId: id,
      source: 'CASHBOOK',
      entryType: input.entryType === 'IN' ? 'IN' : 'OUT',
      category: input.category.trim() || (input.entryType === 'IN' ? 'Other Income' : 'Stock Purchase'),
      amount,
      paymentMethod: input.paymentMethod || 'CASH',
      partyName: input.partyName?.trim() || 'General',
      partyPhone: null,
      customerId: null,
      refNumber: `CB-${String(store.cashbookEntries.length + 1).padStart(3, '0')}`,
      notes: input.notes?.trim() || null,
      attachmentUrl: input.attachmentDataUrl || null,
      entryDate: validDt.toISOString(),
      isActive: true,
    });
    revalidatePath('/owner');
    revalidatePath('/owner/reports');
    revalidatePath('/owner/cashbook');
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  await ensureCashbookTable();

  try {
    let attachmentUrl: string | null = null;
    if (input.attachmentDataUrl && input.attachmentDataUrl.startsWith('data:image/')) {
      const match = input.attachmentDataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        const ext = match[1].replace('jpeg', 'jpg').replace('+xml', '') || 'jpg';
        const buffer = Buffer.from(match[2], 'base64');
        const baseFolder = process.env.CLOUDINARY_FOLDER || 'GeneralShop';
        const prefix = input.entryType === 'IN' ? 'CASH_IN' : 'EXPENSE';
        attachmentUrl = await uploadImageToCloudinaryOrLocal(
          buffer,
          `${generateAutoBillNumber(validDt, prefix)}.${ext}`,
          `${baseFolder}/cashbook`
        );
      }
    }

    const id = randomUUID();
    const now = new Date();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "CashbookEntry"
       ("id", "entryType", "category", "amount", "paymentMethod", "partyName", "notes", "attachmentUrl", "entryDate", "isActive", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10, $10)`,
      id,
      input.entryType === 'IN' ? 'IN' : 'OUT',
      input.category.trim() || (input.entryType === 'IN' ? 'Other Income' : 'Stock Purchase'),
      amount,
      input.paymentMethod || 'CASH',
      input.partyName?.trim() || null,
      input.notes?.trim() || null,
      attachmentUrl,
      validDt,
      now
    );

    try {
      updateTag('owner-metrics');
    } catch {
      // ignore
    }
    revalidatePath('/owner');
    revalidatePath('/owner/reports');
    revalidatePath('/owner/cashbook');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save cashbook entry.' };
  }
}

export async function updateCashbookEntryAction(input: {
  id: string;
  entryType: 'IN' | 'OUT';
  category: string;
  amount: number;
  paymentMethod: string;
  partyName?: string;
  notes?: string;
  entryDate?: string;
  attachmentDataUrl?: string;
  removeAttachment?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, error: 'Please enter a valid amount greater than 0.' };
  }

  const dt = input.entryDate ? new Date(input.entryDate) : new Date();
  const validDt = isNaN(dt.getTime()) ? new Date() : dt;

  if (isDummyMode()) {
    const store = getDummyStore() as any;
    const list: CashbookUnifiedRow[] = Array.isArray(store.cashbookEntries) ? store.cashbookEntries : [];
    const target = list.find((e) => e.rawId === input.id || e.id === input.id);
    if (!target) {
      return { success: false, error: 'Entry not found' };
    }
    target.entryType = input.entryType === 'IN' ? 'IN' : 'OUT';
    target.category = input.category.trim() || target.category;
    target.amount = amount;
    target.paymentMethod = input.paymentMethod || target.paymentMethod;
    target.partyName = input.partyName?.trim() || 'General';
    target.notes = input.notes?.trim() || null;
    target.entryDate = validDt.toISOString();
    if (input.removeAttachment) target.attachmentUrl = null;
    else if (input.attachmentDataUrl) target.attachmentUrl = input.attachmentDataUrl;
    revalidatePath('/owner');
    revalidatePath('/owner/reports');
    revalidatePath('/owner/cashbook');
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  await ensureCashbookTable();

  try {
    const existingRows = await prisma.$queryRawUnsafe<
      Array<{ attachmentUrl: string | null }>
    >(
      `SELECT "attachmentUrl" FROM "CashbookEntry" WHERE "id" = $1 LIMIT 1`,
      input.id
    );
    if (existingRows.length === 0) {
      return { success: false, error: 'Entry not found.' };
    }

    const previousUrl = existingRows[0].attachmentUrl;
    let nextUrl: string | null = previousUrl;

    if (input.attachmentDataUrl && input.attachmentDataUrl.startsWith('data:image/')) {
      const match = input.attachmentDataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        const ext = match[1].replace('jpeg', 'jpg').replace('+xml', '') || 'jpg';
        const buffer = Buffer.from(match[2], 'base64');
        const baseFolder = process.env.CLOUDINARY_FOLDER || 'GeneralShop';
        const prefix = input.entryType === 'IN' ? 'CASH_IN' : 'EXPENSE';
        nextUrl = await uploadImageToCloudinaryOrLocal(
          buffer,
          `${generateAutoBillNumber(validDt, prefix)}.${ext}`,
          `${baseFolder}/cashbook`
        );
      }
    } else if (input.removeAttachment) {
      nextUrl = null;
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "CashbookEntry"
       SET "entryType" = $2,
           "category" = $3,
           "amount" = $4,
           "paymentMethod" = $5,
           "partyName" = $6,
           "notes" = $7,
           "attachmentUrl" = $8,
           "entryDate" = $9,
           "updatedAt" = $10
       WHERE "id" = $1`,
      input.id,
      input.entryType === 'IN' ? 'IN' : 'OUT',
      input.category.trim() || (input.entryType === 'IN' ? 'Other Income' : 'Stock Purchase'),
      amount,
      input.paymentMethod || 'CASH',
      input.partyName?.trim() || null,
      input.notes?.trim() || null,
      nextUrl,
      validDt,
      new Date()
    );

    if (previousUrl && previousUrl !== nextUrl) {
      await deleteImageFromCloudinaryOrLocal(previousUrl);
    }

    try {
      updateTag('owner-metrics');
    } catch {
      // ignore
    }
    revalidatePath('/owner');
    revalidatePath('/owner/reports');
    revalidatePath('/owner/cashbook');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update entry.' };
  }
}

export async function toggleCashbookEntryActiveAction(
  id: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore() as any;
    const list: CashbookUnifiedRow[] = Array.isArray(store.cashbookEntries) ? store.cashbookEntries : [];
    const target = list.find((e) => e.rawId === id || e.id === id);
    if (target) target.isActive = isActive;
    revalidatePath('/owner');
    revalidatePath('/owner/reports');
    revalidatePath('/owner/cashbook');
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }
  await ensureCashbookTable();

  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "CashbookEntry" SET "isActive" = $2, "updatedAt" = $3 WHERE "id" = $1`,
      id,
      isActive,
      new Date()
    );
    try {
      updateTag('owner-metrics');
    } catch {
      // ignore
    }
    revalidatePath('/owner');
    revalidatePath('/owner/reports');
    revalidatePath('/owner/cashbook');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update status.' };
  }
}
