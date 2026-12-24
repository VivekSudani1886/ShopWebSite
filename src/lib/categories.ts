import prisma, { hasPrismaField } from '@/lib/prisma';
import { unstable_cache } from 'next/cache';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

let inMemoryCategoriesCacheActive: string[] | null = null;
let inMemoryCategoriesCacheAll: string[] | null = null;
let inMemoryCategoryGuMap: Record<string, string> | null = null;
let inMemoryCategoryFilterGroups: {
  filterGroupMap: Record<string, string>;
  filterGroupGuMap: Record<string, string>;
} | null = null;
let lastCategoriesFetchTime = 0;
const CATEGORIES_CACHE_TTL = 5 * 60 * 1000; // 5 minutes (invalidated immediately on mutation)

export function invalidateCategoriesMemoryCache() {
  inMemoryCategoriesCacheActive = null;
  inMemoryCategoriesCacheAll = null;
  inMemoryCategoryGuMap = null;
  inMemoryCategoryFilterGroups = null;
  lastCategoriesFetchTime = 0;
}

async function fetchCategoriesFromDb(onlyActive: boolean): Promise<string[]> {
  if (isDummyMode()) {
    const prods = getDummyStore().products.filter((p) => (onlyActive ? p.isActive : true));
    return Array.from(new Set(prods.map((p) => p.category).filter(Boolean) as string[]));
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }
  const now = Date.now();
  const cached = onlyActive ? inMemoryCategoriesCacheActive : inMemoryCategoriesCacheAll;
  if (cached && now - lastCategoriesFetchTime < CATEGORIES_CACHE_TTL) {
    return cached;
  }

  try {
    const whereClause: any = { category: { not: null } };
    if (onlyActive) {
      whereClause.isActive = true;
    }

    const [products, categoryOrders] = await Promise.all([
      prisma.product.findMany({
        where: whereClause,
        select: { category: true },
        distinct: ['category'],
      }),
      prisma.categoryOrder.findMany({
        orderBy: { sortOrder: 'asc' },
      }).catch(() => []),
    ]);

    const orderNames = categoryOrders.map((co) => co.name);
    const productCategories = products.map((p) => p.category as string).filter(Boolean);

    // If onlyActive is true (public site), ONLY include categories that actually have active products
    const distinctCategories = onlyActive
      ? Array.from(new Set(productCategories))
      : Array.from(new Set([...orderNames, ...productCategories]));

    const orderMap = new Map<string, number>();
    categoryOrders.forEach((co) => orderMap.set(co.name, co.sortOrder));

    distinctCategories.sort((a, b) => {
      const orderA = orderMap.has(a) ? orderMap.get(a)! : Number.MAX_SAFE_INTEGER;
      const orderB = orderMap.has(b) ? orderMap.get(b)! : Number.MAX_SAFE_INTEGER;

      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return a.localeCompare(b);
    });

    if (onlyActive) {
      inMemoryCategoriesCacheActive = distinctCategories;
    } else {
      inMemoryCategoriesCacheAll = distinctCategories;
    }
    lastCategoriesFetchTime = now;

    return distinctCategories;
  } catch (err: any) {
    console.error('Failed to fetch categories:', err?.message || err);
    if (cached && cached.length > 0) {
      return cached;
    }
    return [];
  }
}

const getActiveOrderedCategoriesInner = unstable_cache(
  async () => fetchCategoriesFromDb(true),
  ['active-ordered-categories'],
  { tags: ['categories', 'products'], revalidate: 300 }
);

const getAllOrderedCategoriesInner = unstable_cache(
  async () => fetchCategoriesFromDb(false),
  ['all-ordered-categories'],
  { tags: ['categories'], revalidate: 300 }
);

export async function getActiveOrderedCategories() {
  if (isDummyMode()) return fetchCategoriesFromDb(true);
  return getActiveOrderedCategoriesInner();
}

export async function getAllOrderedCategories() {
  if (isDummyMode()) return fetchCategoriesFromDb(false);
  return getAllOrderedCategoriesInner();
}

export async function getOrderedCategories(onlyActive: boolean = false): Promise<string[]> {
  return onlyActive ? getActiveOrderedCategories() : getAllOrderedCategories();
}

async function fetchCategoryGuMapFromDb(): Promise<Record<string, string>> {
  if (isDummyMode()) {
    return { ...getDummyStore().categoryGuMap };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return {};
  }
  const now = Date.now();
  if (inMemoryCategoryGuMap && now - lastCategoriesFetchTime < CATEGORIES_CACHE_TTL) {
    return inMemoryCategoryGuMap;
  }

  try {
    let rows: Array<{ name: string; nameGu?: string | null }> = [];
    if (hasPrismaField('CategoryOrder', 'nameGu')) {
      rows = await prisma.categoryOrder.findMany({
        select: { name: true, nameGu: true },
      });
    } else {
      rows = await prisma.$queryRaw`
        SELECT "name", "nameGu" FROM "CategoryOrder" WHERE "nameGu" IS NOT NULL
      `;
    }

    const map: Record<string, string> = {};
    for (const r of rows) {
      if (r.name && r.nameGu && r.nameGu.trim()) {
        map[r.name] = r.nameGu.trim();
      }
    }
    inMemoryCategoryGuMap = map;
    return map;
  } catch {
    return inMemoryCategoryGuMap || {};
  }
}

const getCategoryGuMapInner = unstable_cache(
  fetchCategoryGuMapFromDb,
  ['category-gu-map'],
  { tags: ['categories'], revalidate: 300 }
);

export async function getCategoryGuMap() {
  if (isDummyMode()) return fetchCategoryGuMapFromDb();
  return getCategoryGuMapInner();
}

export interface CategoryFilterGroupData {
  filterGroupMap: Record<string, string>;
  filterGroupGuMap: Record<string, string>;
}

async function fetchCategoryFilterGroupsFromDb(): Promise<CategoryFilterGroupData> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { filterGroupMap: {}, filterGroupGuMap: {} };
  }
  const now = Date.now();
  if (inMemoryCategoryFilterGroups && now - lastCategoriesFetchTime < CATEGORIES_CACHE_TTL) {
    return inMemoryCategoryFilterGroups;
  }

  try {
    let rows: Array<{
      name: string;
      filterGroup?: string | null;
      filterGroupGu?: string | null;
    }> = [];

    if (hasPrismaField('CategoryOrder', 'filterGroup')) {
      rows = await prisma.categoryOrder.findMany({
        select: { name: true, filterGroup: true, filterGroupGu: true },
      });
    } else {
      rows = await prisma.$queryRaw`
        SELECT "name", "filterGroup", "filterGroupGu" FROM "CategoryOrder" WHERE "filterGroup" IS NOT NULL
      `;
    }

    const filterGroupMap: Record<string, string> = {};
    const filterGroupGuMap: Record<string, string> = {};
    for (const r of rows) {
      const fg = r.filterGroup?.trim();
      if (r.name && fg) {
        filterGroupMap[r.name] = fg;
        const fgGu = r.filterGroupGu?.trim();
        if (fgGu && !filterGroupGuMap[fg]) {
          filterGroupGuMap[fg] = fgGu;
        }
      }
    }

    const result = { filterGroupMap, filterGroupGuMap };
    inMemoryCategoryFilterGroups = result;
    return result;
  } catch {
    return inMemoryCategoryFilterGroups || { filterGroupMap: {}, filterGroupGuMap: {} };
  }
}

export const getCategoryFilterGroups = unstable_cache(
  fetchCategoryFilterGroupsFromDb,
  ['category-filter-groups'],
  { tags: ['categories'], revalidate: 300 }
);


