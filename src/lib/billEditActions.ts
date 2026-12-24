'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { BillStatus } from '@prisma/client';
import { resolveProductOrVariantCostPrice } from '@/lib/costingMatch';
import { revalidatePath, revalidateTag, updateTag } from 'next/cache';

function revalidateAllBillingAndCustomerCaches(customerId?: string | null) {
  try {
    if (typeof updateTag === 'function') {
      updateTag('billing-history');
      updateTag('owner-customers');
      updateTag('owner-metrics');
      if (customerId) updateTag(`customer-${customerId}`);
    }
    revalidateTag('billing-history', 'max');
    revalidateTag('owner-customers', 'max');
    revalidateTag('owner-metrics', 'max');
    if (customerId) {
      revalidateTag(`customer-${customerId}`, 'max');
    }
  } catch (e) {
    console.error('Cache revalidation error:', e);
  }
  revalidatePath('/owner/billing');
  revalidatePath('/owner/billing/history');
  revalidatePath('/owner/customers');
  revalidatePath('/owner/profit');
  revalidatePath('/owner');
  if (customerId) {
    revalidatePath(`/owner/customers/${customerId}`);
  }
}

export interface FullEditBillItemDTO {
  id?: string;
  productId?: string | null;
  productName: string;
  variantName?: string | null;
  quantity: number;
  unitPrice: number;
  isPreviousPurchase?: boolean;
}

export interface FullEditBillDTO {
  id: string;
  billNumber: string;
  billDate: string;
  notes: string;
  paymentReceived: number;
  paymentMethod: string;
  isActive: boolean;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  items: FullEditBillItemDTO[];
}

export async function getBillForFullEditAction(billId: string): Promise<{
  success: boolean;
  bill?: FullEditBillDTO;
  error?: string;
}> {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    const bill = store.bills.find((b) => b.id === billId);
    if (!bill) {
      return { success: false, error: 'Bill not found' };
    }
    return {
      success: true,
      bill: {
        id: bill.id,
        billNumber: bill.billNumber,
        billDate: bill.billDate,
        notes: bill.notes || '',
        paymentReceived: Number(bill.paymentReceived || 0),
        paymentMethod: bill.paymentMethod || 'CASH',
        isActive: bill.isActive !== false,
        customerId: bill.customer?.id || null,
        customerName: bill.customer?.name || 'Customer',
        customerPhone: bill.customer?.phone || '',
        items: bill.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          variantName: it.variantName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          isPreviousPurchase: Boolean(it.isPreviousPurchase),
        })),
      },
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
      include: {
        customer: {
          select: { id: true, name: true, phone: true },
        },
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!bill) {
      return { success: false, error: 'Bill not found' };
    }

    const paidAmt =
      bill.settledAmount !== null && bill.settledAmount !== undefined
        ? Number(bill.settledAmount)
        : bill.paymentReceived !== null && bill.paymentReceived !== undefined
          ? Number(bill.paymentReceived)
          : bill.status === 'PAID'
            ? Number(bill.totalAmount)
            : 0;

    return {
      success: true,
      bill: {
        id: bill.id,
        billNumber: bill.billNumber,
        billDate: bill.billDate.toISOString(),
        notes: bill.notes || '',
        paymentReceived: paidAmt,
        paymentMethod: bill.paymentMethod || 'CASH',
        isActive: bill.isActive !== false,
        customerId: bill.customerId || null,
        customerName: bill.customer?.name || 'Customer',
        customerPhone: bill.customer?.phone || '',
        items: bill.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          variantName: it.variantName,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          isPreviousPurchase: Boolean(it.isPreviousPurchase),
        })),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to load bill for editing' };
  }
}

export async function saveFullEditedBillAction(input: {
  billId: string;
  billNumber: string;
  billDate: string;
  notes?: string;
  paymentReceived: number;
  paymentMethod: string;
  manualTotalAmount?: number;
  items: FullEditBillItemDTO[];
}): Promise<{ success: boolean; error?: string }> {
  const user = await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    const bill = store.bills.find((b) => b.id === input.billId);
    if (!bill) {
      return { success: false, error: 'Bill not found' };
    }
    const nextItems = input.items.map((it, idx) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
      return {
        id: it.id || `${bill.id}_item_${idx}`,
        productId: it.productId || null,
        productName: it.productName,
        productNameGu: null,
        variantName: it.variantName || null,
        variantNameGu: null,
        quantity: qty,
        unitPrice,
        totalPrice: qty * unitPrice,
        isPreviousPurchase: Boolean(it.isPreviousPurchase),
        sourceDate: null,
      };
    });
    const computedTotal = nextItems.reduce((sum, it) => sum + it.totalPrice, 0);
    const totalAmount =
      input.manualTotalAmount !== undefined && Number.isFinite(Number(input.manualTotalAmount))
        ? Math.max(0, Number(input.manualTotalAmount))
        : computedTotal;
    const paidAmount = Math.max(0, Number(input.paymentReceived) || 0);
    bill.billNumber = input.billNumber.trim() || bill.billNumber;
    bill.billDate = input.billDate ? new Date(input.billDate).toISOString() : bill.billDate;
    bill.notes = input.notes || '';
    bill.paymentMethod = input.paymentMethod || 'CASH';
    bill.items = nextItems;
    bill.itemCount = nextItems.length;
    bill.subtotal = computedTotal;
    bill.totalAmount = totalAmount;
    bill.paymentReceived = paidAmount;
    bill.settledAmount = paidAmount;
    bill.finalBalance = bill.previousBalance + totalAmount - paidAmount;
    bill.status = paidAmount >= totalAmount ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'PENDING';
    revalidateAllBillingAndCustomerCaches(bill.customer?.id);
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const existing = await prisma.bill.findUnique({
      where: { id: input.billId },
      include: { items: true },
    });
    if (!existing) {
      return { success: false, error: 'Bill not found' };
    }

    const cleanBillNo = input.billNumber.trim();
    if (!cleanBillNo) {
      return { success: false, error: 'Bill number is required' };
    }

    const cleanItems = (input.items || []).filter(
      (it) => it.productName.trim() && Number(it.quantity) > 0
    );

    const computedTotal =
      cleanItems.length > 0
        ? cleanItems.reduce(
            (sum, it) => sum + Number(it.quantity) * Number(it.unitPrice || 0),
            0
          )
        : Number(input.manualTotalAmount ?? existing.totalAmount);

    if (Number.isNaN(computedTotal) || computedTotal < 0) {
      return { success: false, error: 'Total amount cannot be negative' };
    }

    const paid = Math.max(0, Number(input.paymentReceived || 0));
    let newStatus: BillStatus = BillStatus.PENDING;
    if (computedTotal === 0 || paid >= computedTotal) {
      newStatus = BillStatus.PAID;
    } else if (paid > 0) {
      newStatus = BillStatus.PARTIAL;
    }

    // Preserve historical costPrice snapshots from existing bill items; only resolve current Product costPrice for new/uncosted items
    const existingCostByItemId = new Map<string, number>();
    const existingCostByKey = new Map<string, number>();
    for (const oldIt of existing.items) {
      if (oldIt.costPrice !== null && oldIt.costPrice !== undefined) {
        const c = Number(oldIt.costPrice);
        if (Number.isFinite(c)) {
          existingCostByItemId.set(oldIt.id, c);
          const key = `${oldIt.productId || oldIt.productName.toLowerCase().trim()}::${(oldIt.variantName || '').toLowerCase().trim()}`;
          if (!existingCostByKey.has(key)) {
            existingCostByKey.set(key, c);
          }
        }
      }
    }

    const prodIds = Array.from(
      new Set(
        cleanItems
          .map((it) => it.productId)
          .filter((id): id is string => Boolean(id))
      )
    );
    const missingIdNames = Array.from(
      new Set(
        cleanItems
          .filter((it) => !it.productId && it.productName?.trim())
          .map((it) => it.productName.trim())
      )
    );
    const costProducts =
      prodIds.length > 0 || missingIdNames.length > 0
        ? await prisma.product.findMany({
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

    const resolveItemCost = (item: FullEditBillItemDTO): number | null => {
      if (item.id && existingCostByItemId.has(item.id)) {
        return existingCostByItemId.get(item.id)!;
      }
      const key = `${item.productId || item.productName.toLowerCase().trim()}::${(item.variantName || '').toLowerCase().trim()}`;
      if (existingCostByKey.has(key)) {
        return existingCostByKey.get(key)!;
      }
      const p =
        (item.productId ? costProdMap.get(item.productId) : undefined) ??
        costProdByNameMap.get(item.productName.toLowerCase().trim());
      return resolveProductOrVariantCostPrice(p, item.variantName, item.unitPrice);
    };

    const parsedDate = input.billDate ? new Date(input.billDate) : existing.billDate;
    const prevBal = Number(existing.previousBalance || 0);
    const newFinalBalance = prevBal + computedTotal - paid;

    await prisma.$transaction(async (tx) => {
      if (cleanItems.length > 0) {
        await tx.billItem.deleteMany({
          where: { billId: existing.id },
        });
        await tx.billItem.createMany({
          data: cleanItems.map((it) => ({
            billId: existing.id,
            productId: it.productId || null,
            productName: it.productName.trim(),
            variantName: it.variantName?.trim() || null,
            quantity: Number(it.quantity),
            unitPrice: Number(it.unitPrice || 0),
            costPrice: resolveItemCost(it),
            totalPrice: Number(it.quantity) * Number(it.unitPrice || 0),
            isPreviousPurchase: Boolean(it.isPreviousPurchase),
          })),
        });
      }

      await tx.bill.update({
        where: { id: existing.id },
        data: {
          billNumber: cleanBillNo,
          billDate: Number.isNaN(parsedDate.getTime()) ? existing.billDate : parsedDate,
          totalAmount: computedTotal,
          subtotal: computedTotal,
          paymentReceived: paid,
          settledAmount: paid > 0 ? paid : null,
          settledAt: newStatus === BillStatus.PAID ? existing.settledAt || new Date() : null,
          paymentMethod: input.paymentMethod || existing.paymentMethod || 'CASH',
          finalBalance: newFinalBalance,
          status: newStatus,
          notes: input.notes?.trim() || null,
        },
      });

      await tx.activityLog.create({
        data: {
          userEmail: user.email || user.username,
          action: 'FULL_EDIT_BILL',
          details: {
            billId: existing.id,
            billNumber: cleanBillNo,
            customerId: existing.customerId,
            oldAmount: Number(existing.totalAmount),
            newAmount: computedTotal,
            itemCount: cleanItems.length,
          },
        },
      });
    });

    revalidateAllBillingAndCustomerCaches(existing.customerId);
    return { success: true };
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return { success: false, error: 'A bill with this Bill Number already exists.' };
    }
    console.error('saveFullEditedBillAction error:', err);
    return { success: false, error: err?.message || 'Failed to save bill changes' };
  }
}
