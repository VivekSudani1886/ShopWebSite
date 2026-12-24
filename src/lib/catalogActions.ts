'use server';

import prisma, { hasPrismaField } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import {
  getActiveOrderedCategories,
  getAllOrderedCategories,
  getCategoryGuMap,
  invalidateCategoriesMemoryCache,
} from '@/lib/categories';
import { invalidateProductsMemoryCache } from '@/lib/products';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { unstable_cache, revalidatePath, revalidateTag, updateTag } from 'next/cache';

export interface CatalogVariant {
  name: string;
  nameGu?: string | null;
  pieces?: string | number;
  pcs?: string | number;
  perPieceMrp?: string | number;
  mrp?: string | number;
  price: string | number;
}

export interface CatalogProduct {
  id: string;
  name: string;
  nameGu?: string | null;
  category: string | null;
  description: string | null;
  price: number | null;
  variants: CatalogVariant[];
}

export interface CatalogData {
  categories: string[];
  categoryGuMap?: Record<string, string>;
  products: CatalogProduct[];
  totalProducts: number;
  totalVariants: number;
}

async function fetchAllCatalogProductsFromDb(includeInactive: boolean = false): Promise<CatalogData> {
  try {
    const productWhere = includeInactive ? undefined : { isActive: true };
    const [categories, categoryGuMap, rawProducts] = await Promise.all([
      includeInactive ? getAllOrderedCategories() : getActiveOrderedCategories(),
      getCategoryGuMap(),
      (async () => {
        if (hasPrismaField('Product', 'nameGu')) {
          return await prisma.product.findMany({
            where: productWhere,
            select: {
              id: true,
              name: true,
              nameGu: true,
              category: true,
              description: true,
              price: true,
              variants: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
          });
        }
        const base = await prisma.product.findMany({
          where: productWhere,
          select: {
            id: true,
            name: true,
            category: true,
            description: true,
            price: true,
            variants: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        });
        try {
          const guRows: Array<{ id: string; nameGu: string | null }> = includeInactive
            ? await prisma.$queryRaw`
                SELECT "id", "nameGu" FROM "Product" WHERE "nameGu" IS NOT NULL
              `
            : await prisma.$queryRaw`
                SELECT "id", "nameGu" FROM "Product" WHERE "isActive" = true AND "nameGu" IS NOT NULL
              `;
          const guMap = new Map(guRows.map((r) => [r.id, r.nameGu]));
          return base.map((r) => ({ ...r, nameGu: guMap.get(r.id) ?? null }));
        } catch {
          return base.map((r) => ({ ...r, nameGu: null }));
        }
      })(),
    ]);

    const finalCategories =
      categories.length > 0
        ? categories
        : Array.from(new Set(rawProducts.map((p) => p.category).filter(Boolean) as string[])).sort((a, b) =>
            a.localeCompare(b)
          );

    const categoryOrderMap = new Map(finalCategories.map((cat, idx) => [cat, idx]));

    const getVariantCount = (p: { variants?: any }): number => {
      if (!p.variants) return 0;
      if (Array.isArray(p.variants)) return p.variants.length;
      if (typeof p.variants === 'string') {
        try {
          const parsed = JSON.parse(p.variants);
          return Array.isArray(parsed) ? parsed.length : 0;
        } catch {
          return 0;
        }
      }
      return 0;
    };

    // Sort by Category order first, then within category: number of variants DESC, then product name ASC
    const sorted = rawProducts.slice().sort((a, b) => {
      const orderA =
        a.category && categoryOrderMap.has(a.category) ? categoryOrderMap.get(a.category)! : 9999;
      const orderB =
        b.category && categoryOrderMap.has(b.category) ? categoryOrderMap.get(b.category)! : 9999;
      if (orderA !== orderB) return orderA - orderB;
      if ((a.category || '') !== (b.category || '')) return (a.category || '').localeCompare(b.category || '');

      const countA = getVariantCount(a);
      const countB = getVariantCount(b);
      if (countA !== countB) {
        return countB - countA;
      }

      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });

    let totalVariantsCount = 0;

    const products: CatalogProduct[] = sorted.map((p) => {
      let variants: CatalogVariant[] = [];
      if (p.variants) {
        if (Array.isArray(p.variants)) {
          variants = p.variants as unknown as CatalogVariant[];
        } else if (typeof p.variants === 'string') {
          try {
            variants = JSON.parse(p.variants);
          } catch {
            variants = [];
          }
        }
      }
      totalVariantsCount += variants.length;

      return {
        id: p.id,
        name: p.name,
        nameGu: (p as { nameGu?: string | null }).nameGu ?? null,
        category: p.category,
        description: p.description,
        price: p.price ? Number(p.price) : null,
        variants,
      };
    });

    return {
      categories: finalCategories,
      categoryGuMap,
      products,
      totalProducts: products.length,
      totalVariants: totalVariantsCount,
    };
  } catch (error) {
    console.error('Failed to fetch full catalog products:', error);
    return {
      categories: [],
      products: [],
      totalProducts: 0,
      totalVariants: 0,
    };
  }
}

function buildDummyCatalogData(includeInactive: boolean): CatalogData {
  const store = getDummyStore();
  const prods = store.products.filter((p) => (includeInactive ? true : p.isActive));
  const categories = Array.from(new Set(prods.map((p) => p.category).filter(Boolean) as string[]));
  let totalVariants = 0;
  const products: CatalogProduct[] = prods.map((p) => {
    const rawVars = Array.isArray(p.variants) ? (p.variants as any[]) : [];
    const activeVars = includeInactive ? rawVars : rawVars.filter((v) => v.isActive !== false);
    const variants: CatalogVariant[] = activeVars.map((v) => ({
      name: String(v.name || ''),
      nameGu: v.nameGu ?? null,
      pieces: v.pieces ?? v.pcs,
      pcs: v.pcs ?? v.pieces,
      perPieceMrp: v.perPieceMrp ?? v.mrp,
      mrp: v.mrp ?? v.perPieceMrp,
      price: v.price ?? 0,
    }));
    totalVariants += variants.length > 0 ? variants.length : p.price != null ? 1 : 0;
    return {
      id: p.id,
      name: p.name,
      nameGu: p.nameGu ?? null,
      category: p.category,
      description: p.description,
      price: p.price,
      variants,
    };
  });
  return {
    categories,
    categoryGuMap: { ...store.categoryGuMap },
    products,
    totalProducts: products.length,
    totalVariants,
  };
}

const getAllCatalogProductsInner = unstable_cache(
  () => fetchAllCatalogProductsFromDb(false),
  ['all-catalog-pdf-products'],
  { tags: ['products', 'categories'], revalidate: 180 }
);

export async function getAllCatalogProducts(): Promise<CatalogData> {
  if (isDummyMode()) {
    return buildDummyCatalogData(false);
  }
  return getAllCatalogProductsInner();
}

const getCachedOwnerCatalogProducts = unstable_cache(
  () => fetchAllCatalogProductsFromDb(true),
  ['all-owner-catalog-pdf-products'],
  { tags: ['products', 'categories'], revalidate: 180 }
);

export async function getAllOwnerCatalogProducts(): Promise<CatalogData> {
  await requireAdmin();
  if (isDummyMode()) {
    return buildDummyCatalogData(true);
  }
  return getCachedOwnerCatalogProducts();
}

export async function refreshPublicCatalogAction(): Promise<{ success: boolean }> {
  invalidateProductsMemoryCache();
  invalidateCategoriesMemoryCache();
  try {
    if (typeof updateTag === 'function') {
      updateTag('products');
      updateTag('categories');
    }
    (revalidateTag as any)('products', 'max');
    (revalidateTag as any)('categories', 'max');
  } catch {}
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/catalog/pdf');
  return { success: true };
}

export async function refreshOwnerCatalogAction(): Promise<{ success: boolean }> {
  await requireAdmin();
  invalidateProductsMemoryCache();
  invalidateCategoriesMemoryCache();
  try {
    if (typeof updateTag === 'function') {
      updateTag('products');
      updateTag('categories');
      updateTag('owner-metrics');
      updateTag('owner-billing');
    }
    (revalidateTag as any)('products', 'max');
    (revalidateTag as any)('categories', 'max');
    (revalidateTag as any)('owner-metrics', 'max');
    (revalidateTag as any)('owner-billing', 'max');
  } catch {}
  revalidatePath('/owner');
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/owner/billing');
  revalidatePath('/owner/bulk-update-costing');
  revalidatePath('/owner/profit');
  return { success: true };
}

