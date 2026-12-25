'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath, revalidateTag, updateTag } from 'next/cache';
import { parseProductVariants } from '@/lib/variantDisplay';
import { resolveProductOrVariantCostPrice } from '@/lib/costingMatch';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export interface CostingVariantRow {
  index: number;
  name: string;
  nameGu?: string | null;
  pieces?: string | number | null;
  sellingPrice: number;
  costPrice: number | null;
  isActive: boolean;
}

export interface CostingProductRow {
  id: string;
  name: string;
  nameGu?: string | null;
  category?: string | null;
  isActive: boolean;
  price: number | null;
  costPrice: number | null;
  variants: CostingVariantRow[];
}

export async function getCostingCatalogAction(): Promise<CostingProductRow[]> {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    return store.products.map((p) => {
      const costInfo = store.productCostPrices[p.id];
      const rawVars = Array.isArray(p.variants) ? (p.variants as any[]) : [];
      return {
        id: p.id,
        name: p.name,
        nameGu: p.nameGu,
        category: p.category,
        isActive: p.isActive,
        price: p.price,
        costPrice: costInfo?.costPrice ?? null,
        variants: rawVars.map((v, idx) => ({
          index: idx,
          name: String(v.name || ''),
          nameGu: v.nameGu ?? null,
          pieces: v.pieces ?? null,
          sellingPrice: Number(v.price ?? 0),
          costPrice: costInfo?.variants?.[idx]?.costPrice ?? (v.costPrice != null ? Number(v.costPrice) : null),
          isActive: v.isActive !== false,
        })),
      };
    });
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }

  const products = await prisma.product.findMany({
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      nameGu: true,
      category: true,
      isActive: true,
      price: true,
      costPrice: true,
      variants: true,
    },
  });

  return products.map((p) => {
    const parsedVariants = parseProductVariants<any>(p.variants);
    const variants: CostingVariantRow[] = parsedVariants.map((v, idx) => ({
      index: idx,
      name: String(v?.name || `Variant ${idx + 1}`),
      nameGu: v?.nameGu || null,
      pieces: v?.pieces ?? v?.pcs ?? null,
      sellingPrice: Number(v?.price || 0),
      costPrice:
        v?.costPrice !== undefined && v?.costPrice !== null && v?.costPrice !== ''
          ? Number(v.costPrice)
          : null,
      isActive: v?.isActive !== false && v?.isActive !== 'false',
    }));

    return {
      id: p.id,
      name: p.name,
      nameGu: p.nameGu || null,
      category: p.category || null,
      isActive: p.isActive,
      price: p.price !== null && p.price !== undefined ? Number(p.price) : null,
      costPrice: p.costPrice !== null && p.costPrice !== undefined ? Number(p.costPrice) : null,
      variants,
    };
  });
}

export async function updateProductCostingAction(input: {
  productId: string;
  costPrice?: number | null;
  variantCosts?: Array<{ index: number; costPrice: number | null }>;
}): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    const product = store.products.find((p) => p.id === input.productId);
    if (!product) {
      return { success: false, error: 'Product not found' };
    }
    const existingCost = store.productCostPrices[input.productId] || {
      costPrice: null,
      variants: [],
    };
    const nextVariants = [...existingCost.variants];
    const nextCostPrice =
      input.costPrice !== undefined
        ? input.costPrice !== null && Number.isFinite(Number(input.costPrice))
          ? Number(input.costPrice)
          : null
        : existingCost.costPrice;

    if (input.variantCosts && input.variantCosts.length > 0) {
      for (const vc of input.variantCosts) {
        const val =
          vc.costPrice !== null && vc.costPrice !== undefined && Number.isFinite(Number(vc.costPrice))
            ? Number(vc.costPrice)
            : null;
        while (nextVariants.length <= vc.index) {
          nextVariants.push({ costPrice: null });
        }
        nextVariants[vc.index] = { costPrice: val };
      }
    }
    store.productCostPrices[input.productId] = {
      costPrice: nextCostPrice,
      variants: nextVariants,
    };
    revalidatePath('/owner/bulk-update-costing');
    revalidatePath('/owner/profit');
    revalidatePath('/owner/products');
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const product = await prisma.product.findUnique({
      where: { id: input.productId },
      select: { id: true, variants: true },
    });
    if (!product) {
      return { success: false, error: 'Product not found' };
    }

    const updateData: any = {};
    if (input.costPrice !== undefined) {
      updateData.costPrice =
        input.costPrice !== null && Number.isFinite(Number(input.costPrice))
          ? Number(input.costPrice)
          : null;
    }

    if (input.variantCosts && input.variantCosts.length > 0) {
      const parsed = parseProductVariants<any>(product.variants);
      const costMap = new Map(input.variantCosts.map((vc) => [vc.index, vc.costPrice]));
      const updatedVariants = parsed.map((v, idx) => {
        if (!costMap.has(idx)) return v;
        const c = costMap.get(idx);
        return {
          ...v,
          costPrice: c !== null && c !== undefined && Number.isFinite(Number(c)) ? Number(c) : null,
        };
      });
      updateData.variants = updatedVariants;
    }

    await prisma.product.update({
      where: { id: input.productId },
      data: updateData,
    });

    try {
      if (typeof updateTag === 'function') {
        updateTag('products');
      }
      revalidateTag('products', 'max');
    } catch {}
    revalidatePath('/owner/bulk-update-costing');
    revalidatePath('/owner/profit');
    revalidatePath('/owner/products');

    return { success: true };
  } catch (err: any) {
    console.error('updateProductCostingAction error:', err);
    return { success: false, error: err?.message || 'Failed to update costing price' };
  }
}

export interface ProfitBillItemDTO {
  id: string;
  productName: string;
  variantName: string | null;
  quantity: number;
  sellRate: number;
  costRate: number | null;
  sellTotal: number;
  costTotal: number;
  profit: number;
  marginPct: number | null;
}

export interface ProfitBillRowDTO {
  id: string;
  billNumber: string;
  billDate: string;
  customerName: string;
  customerPhone: string;
  status: string;
  sellTotal: number;
  costTotal: number;
  profit: number;
  marginPct: number | null;
  missingCostCount: number;
  items: ProfitBillItemDTO[];
}

export interface ProfitSummaryDTO {
  billCount: number;
  totalSales: number;
  totalCost: number;
  totalProfit: number;
  overallMarginPct: number | null;
  bills: ProfitBillRowDTO[];
}

export async function getProfitPerBillAction(filter?: {
  search?: string;
  dateRange?: 'all' | 'today' | 'this_week' | 'this_month';
}): Promise<ProfitSummaryDTO> {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    const bills: ProfitBillRowDTO[] = store.bills.map((b) => {
      const items: ProfitBillItemDTO[] = b.items.map((it) => {
        const unitCost = Number((it.unitPrice * 0.82).toFixed(2));
        const totalCost = Number((unitCost * it.quantity).toFixed(2));
        const profitVal = Number((it.totalPrice - totalCost).toFixed(2));
        return {
          id: it.id,
          productName: it.productName,
          variantName: it.variantName,
          quantity: it.quantity,
          sellRate: it.unitPrice,
          costRate: unitCost,
          sellTotal: it.totalPrice,
          costTotal: totalCost,
          profit: profitVal,
          marginPct: it.totalPrice > 0 ? Number(((profitVal / it.totalPrice) * 100).toFixed(1)) : null,
        };
      });
      const sellTotal = items.reduce((s, x) => s + x.sellTotal, 0);
      const costTotal = items.reduce((s, x) => s + x.costTotal, 0);
      const profit = Number((sellTotal - costTotal).toFixed(2));
      return {
        id: b.id,
        billNumber: b.billNumber,
        billDate: b.billDate,
        customerName: b.customer.name,
        customerPhone: b.customer.phone,
        status: b.status,
        sellTotal,
        costTotal,
        profit,
        marginPct: sellTotal > 0 ? Number(((profit / sellTotal) * 100).toFixed(1)) : null,
        missingCostCount: 0,
        items,
      };
    });
    const totalSales = bills.reduce((s, b) => s + b.sellTotal, 0);
    const totalCost = bills.reduce((s, b) => s + b.costTotal, 0);
    const totalProfit = Number((totalSales - totalCost).toFixed(2));
    return {
      billCount: bills.length,
      totalSales,
      totalCost,
      totalProfit,
      overallMarginPct: totalSales > 0 ? Number(((totalProfit / totalSales) * 100).toFixed(1)) : null,
      bills,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return {
      billCount: 0,
      totalSales: 0,
      totalCost: 0,
      totalProfit: 0,
      overallMarginPct: null,
      bills: [],
    };
  }

  const whereClause: any = {
    isActive: true,
    items: { some: {} },
  };

  if (filter?.search && filter.search.trim()) {
    const q = filter.search.trim();
    whereClause.OR = [
      { billNumber: { contains: q, mode: 'insensitive' } },
      { customer: { name: { contains: q, mode: 'insensitive' } } },
      { customer: { phone: { contains: q } } },
    ];
  }

  if (filter?.dateRange && filter.dateRange !== 'all') {
    const now = new Date();
    if (filter.dateRange === 'today') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      whereClause.billDate = { gte: startOfDay };
    } else if (filter.dateRange === 'this_week') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay());
      startOfWeek.setHours(0, 0, 0, 0);
      whereClause.billDate = { gte: startOfWeek };
    } else if (filter.dateRange === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      whereClause.billDate = { gte: startOfMonth };
    }
  }

  const bills = await prisma.bill.findMany({
    where: whereClause,
    select: {
      id: true,
      billNumber: true,
      billDate: true,
      status: true,
      customer: {
        select: { name: true, phone: true },
      },
      items: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          productId: true,
          productName: true,
          variantName: true,
          quantity: true,
          unitPrice: true,
          totalPrice: true,
          costPrice: true,
        },
      },
    },
    orderBy: { billDate: 'desc' },
    take: 200,
  });

  // Only fetch products for items that don't have a snapshot costPrice
  const missingProductIds = new Set<string>();
  const missingProductNames = new Set<string>();
  for (const b of bills) {
    for (const it of b.items) {
      if (it.costPrice === null || it.costPrice === undefined) {
        if (it.productId) missingProductIds.add(it.productId);
        if (it.productName) missingProductNames.add(it.productName.trim());
      }
    }
  }

  const productFilters: Array<Record<string, unknown>> = [];
  if (missingProductIds.size > 0) {
    productFilters.push({ id: { in: Array.from(missingProductIds) } });
  }
  if (missingProductNames.size > 0) {
    productFilters.push({ name: { in: Array.from(missingProductNames) } });
  }

  const products =
    productFilters.length > 0
      ? await prisma.product.findMany({
          where: { OR: productFilters },
          select: { id: true, name: true, costPrice: true, variants: true },
        })
      : [];

  const prodById = new Map(products.map((p) => [p.id, p]));
  const prodByName = new Map(
    products.map((p) => [p.name.toLowerCase().trim(), p])
  );
  const fallbackCostCache = new Map<string, number | null>();

  const resolveFallbackCost = (
    productId: string | null,
    productName: string,
    variantName: string | null,
    sellRate: number
  ): number | null => {
    const cacheKey = `${productId ?? ''}|${productName.toLowerCase().trim()}|${variantName ?? ''}|${sellRate}`;
    if (fallbackCostCache.has(cacheKey)) {
      return fallbackCostCache.get(cacheKey) ?? null;
    }
    const prod =
      (productId ? prodById.get(productId) : undefined) ??
      prodByName.get(productName.toLowerCase().trim());
    const resolved = resolveProductOrVariantCostPrice(prod, variantName, sellRate);
    fallbackCostCache.set(cacheKey, resolved);
    return resolved;
  };

  let totalSales = 0;
  let totalCostedSales = 0;
  let totalCost = 0;
  let totalProfit = 0;

  const rows: ProfitBillRowDTO[] = bills.map((b) => {
    let billSell = 0;
    let billCostedSell = 0;
    let billCost = 0;
    let billProfit = 0;
    let missingCostCount = 0;

    const items: ProfitBillItemDTO[] = b.items.map((it) => {
      const qty = Number(it.quantity || 0);
      const sellRate = Number(it.unitPrice || 0);
      const sellTotal = Number(it.totalPrice || qty * sellRate);

      const snapshotCost =
        it.costPrice !== null && it.costPrice !== undefined ? Number(it.costPrice) : null;
      const costRate =
        snapshotCost ??
        resolveFallbackCost(it.productId, it.productName, it.variantName, sellRate);

      if (costRate === null) {
        missingCostCount++;
      } else {
        billCostedSell += sellTotal;
      }

      const costTotal = costRate !== null ? qty * costRate : 0;
      const itemProfit = costRate !== null ? sellTotal - costTotal : 0;
      const marginPct =
        costRate !== null && sellTotal > 0
          ? Number(((itemProfit / sellTotal) * 100).toFixed(1))
          : null;

      billSell += sellTotal;
      billCost += costTotal;
      billProfit += itemProfit;

      return {
        id: it.id,
        productName: it.productName,
        variantName: it.variantName,
        quantity: qty,
        sellRate,
        costRate,
        sellTotal,
        costTotal,
        profit: itemProfit,
        marginPct,
      };
    });

    const billMarginPct =
      billCostedSell > 0 ? Number(((billProfit / billCostedSell) * 100).toFixed(1)) : null;

    totalSales += billSell;
    totalCostedSales += billCostedSell;
    totalCost += billCost;
    totalProfit += billProfit;

    return {
      id: b.id,
      billNumber: b.billNumber,
      billDate: b.billDate.toISOString(),
      customerName: b.customer?.name || 'Customer',
      customerPhone: b.customer?.phone || '',
      status: b.status,
      sellTotal: billSell,
      costTotal: billCost,
      profit: billProfit,
      marginPct: billMarginPct,
      missingCostCount,
      items,
    };
  });

  const overallMarginPct =
    totalCostedSales > 0 ? Number(((totalProfit / totalCostedSales) * 100).toFixed(1)) : null;

  return {
    billCount: rows.length,
    totalSales,
    totalCost,
    totalProfit,
    overallMarginPct,
    bills: rows,
  };
}
