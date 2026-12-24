import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getOrderedCategories } from '@/lib/categories';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import BulkPriceUpdateClient, {
  type BulkPriceProductItem,
} from '@/components/owner/BulkPriceUpdateClient';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bulk Update & Costing Prices',
  description: 'Update sell prices and costing prices for multiple products and variants at once.',
};

export default async function BulkUpdateAndCostingPage() {
  await requireAdmin();

  const [rawProducts, orderedCategories] = await Promise.all([
    isDummyMode()
      ? Promise.resolve(
          getDummyStore().products.map((p) => {
            const c = getDummyStore().productCostPrices[p.id];
            return {
              id: p.id,
              name: p.name,
              nameGu: p.nameGu,
              category: p.category,
              isActive: p.isActive,
              price: p.price,
              costPrice: c?.costPrice ?? null,
              variants: p.variants,
            };
          })
        )
      : process.env.DATABASE_URL?.trim()
      ? prisma.product.findMany({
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
        })
      : Promise.resolve([]),
    getOrderedCategories(),
  ]);

  const products: BulkPriceProductItem[] = rawProducts.map((p) => {
    const rawVars = Array.isArray(p.variants) ? (p.variants as Record<string, unknown>[]) : [];
    const variants = rawVars.map((v, index) => ({
      index,
      name: String(v.name ?? '').trim(),
      nameGu: typeof v.nameGu === 'string' ? v.nameGu.trim() : undefined,
      price:
        v.price !== null && v.price !== undefined && !isNaN(Number(v.price))
          ? Number(v.price)
          : null,
      costPrice:
        v.costPrice !== null && v.costPrice !== undefined && !isNaN(Number(v.costPrice))
          ? Number(v.costPrice)
          : null,
      isActive: v.isActive !== false && v.isActive !== 'false',
      pieces: (v.pieces ?? v.pcs ?? '').toString().trim() || null,
      perPieceMrp: (v.perPieceMrp ?? v.mrp ?? '').toString().trim() || null,
    }));

    return {
      id: p.id,
      name: p.name,
      nameGu: p.nameGu ?? null,
      category: p.category || 'Uncategorized',
      isActive: p.isActive,
      price: p.price !== null && p.price !== undefined ? Number(p.price) : null,
      costPrice: p.costPrice !== null && p.costPrice !== undefined ? Number(p.costPrice) : null,
      variants,
    };
  });

  return <BulkPriceUpdateClient products={products} categories={orderedCategories} />;
}
