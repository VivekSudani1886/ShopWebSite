import prisma, { hasPrismaField } from '@/lib/prisma';
import { unstable_cache } from 'next/cache';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export interface ProductRecord {
  id: string;
  name: string;
  nameGu: string | null;
  category: string | null;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  imagePublicId: string | null;
  variants: any;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

let inMemoryProductsCache: ProductRecord[] | null = null;
let lastProductsFetchTime = 0;
const PRODUCTS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes (invalidated immediately on mutation)

export function invalidateProductsMemoryCache() {
  inMemoryProductsCache = null;
  lastProductsFetchTime = 0;
}

async function fetchAllProductsFromDb(): Promise<ProductRecord[]> {
  if (isDummyMode()) {
    return getDummyStore().products;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }
  const now = Date.now();
  if (inMemoryProductsCache && now - lastProductsFetchTime < PRODUCTS_CACHE_TTL) {
    return inMemoryProductsCache;
  }

  try {
    let raw: Array<{
      id: string;
      name: string;
      nameGu?: string | null;
      category: string | null;
      description: string | null;
      price: any;
      imageUrl: string | null;
      imagePublicId: string | null;
      variants: any;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>;

    if (hasPrismaField('Product', 'nameGu')) {
      raw = await prisma.product.findMany({
        select: {
          id: true,
          name: true,
          nameGu: true,
          category: true,
          description: true,
          price: true,
          imageUrl: true,
          imagePublicId: true,
          variants: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } else {
      // Fallback when long-lived dev process holds pre-migration .prisma/client module in memory
      raw = await prisma.product.findMany({
        select: {
          id: true,
          name: true,
          category: true,
          description: true,
          price: true,
          imageUrl: true,
          imagePublicId: true,
          variants: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      try {
        const guRows: Array<{ id: string; nameGu: string | null }> = await prisma.$queryRaw`
          SELECT "id", "nameGu" FROM "Product" WHERE "nameGu" IS NOT NULL
        `;
        const guMap = new Map(guRows.map((r) => [r.id, r.nameGu]));
        raw = raw.map((r) => ({ ...r, nameGu: guMap.get(r.id) ?? null }));
      } catch {
        // ignore if column unavailable
      }
    }

    const mapped = raw.map((p) => ({
      ...p,
      nameGu: p.nameGu ?? null,
      price: p.price ? Number(p.price) : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    }));

    inMemoryProductsCache = mapped;
    lastProductsFetchTime = now;
    return mapped;
  } catch (err: any) {
    console.error('[Products Service] Database fetch error:', err?.message || err);
    if (inMemoryProductsCache && inMemoryProductsCache.length > 0) {
      console.warn('[Products Service] Serving stale in-memory cache to prevent downtime.');
      return inMemoryProductsCache;
    }
    return [];
  }
}

const getAllProductsCachedInner = unstable_cache(
  fetchAllProductsFromDb,
  ['all-products-full-list'],
  { tags: ['products'], revalidate: 60 }
);

export async function getAllProductsCached(): Promise<ProductRecord[]> {
  if (isDummyMode()) {
    return getDummyStore().products;
  }
  return getAllProductsCachedInner();
}

const getProductByIdFastInner = unstable_cache(
  async (id: string): Promise<ProductRecord | null> => {
    const now = Date.now();
    if (inMemoryProductsCache && now - lastProductsFetchTime < PRODUCTS_CACHE_TTL) {
      const hit = inMemoryProductsCache.find((p) => p.id === id);
      if (hit) return hit;
    }

    const found = await prisma.product.findUnique({
      where: { id },
    });
    if (!found) return null;

    const foundRecord = found as typeof found & { nameGu?: string | null };
    let resolvedNameGu = foundRecord.nameGu ?? null;
    if (foundRecord.nameGu === undefined) {
      try {
        const rows: Array<{ nameGu: string | null }> = await prisma.$queryRaw`
          SELECT "nameGu" FROM "Product" WHERE "id" = ${found.id} LIMIT 1
        `;
        resolvedNameGu = rows[0]?.nameGu ?? null;
      } catch {
        resolvedNameGu = null;
      }
    }

    return {
      id: found.id,
      name: found.name,
      nameGu: resolvedNameGu,
      category: found.category,
      description: found.description,
      price: found.price ? Number(found.price) : null,
      imageUrl: found.imageUrl,
      imagePublicId: found.imagePublicId,
      variants: found.variants,
      isActive: found.isActive,
      createdAt: found.createdAt.toISOString(),
      updatedAt: found.updatedAt.toISOString(),
    };
  },
  ['product-by-id-fast'],
  { tags: ['products'], revalidate: 60 }
);

export async function getProductByIdFast(id: string): Promise<ProductRecord | null> {
  if (isDummyMode()) {
    return getDummyStore().products.find((p) => p.id === id) ?? null;
  }
  return getProductByIdFastInner(id);
}

const getAllActiveProductsCachedInner = unstable_cache(
  async () => {
    const all = await getAllProductsCached();
    return all
      .filter((p) => p.isActive)
      .map((p) => {
        if (!p.variants) return p;
        try {
          const raw = typeof p.variants === 'string' ? JSON.parse(p.variants) : p.variants;
          if (Array.isArray(raw)) {
            const activeVariants = raw
              .filter((v: any) => v.isActive !== false && v.isActive !== 'false')
              .sort((a: any, b: any) => {
                const ordA =
                  a.order !== undefined && a.order !== null && a.order !== ''
                    ? Number(a.order)
                    : 9999;
                const ordB =
                  b.order !== undefined && b.order !== null && b.order !== ''
                    ? Number(b.order)
                    : 9999;
                return ordA - ordB;
              });
            return {
              ...p,
              variants: activeVariants,
            };
          }
        } catch { }
        return p;
      });
  },
  ['all-active-products-list'],
  { tags: ['products'], revalidate: 60 }
);

export async function getAllActiveProductsCached() {
  if (isDummyMode()) {
    return getDummyStore().products.filter((p) => p.isActive);
  }
  return getAllActiveProductsCachedInner();
}

export { filterAndSortProducts, type FilterAndSortOptions } from '@/lib/productFiltering';
