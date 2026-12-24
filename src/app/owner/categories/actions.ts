'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { revalidatePath, revalidateTag } from 'next/cache';
import { invalidateCategoriesMemoryCache } from '@/lib/categories';
import { invalidateProductsMemoryCache } from '@/lib/products';

export async function updateCategoryOrders(orderedCategories: string[]) {
  await requireAdmin();
  if (isDummyMode()) {
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  try {
    if ((prisma as any).categoryOrder) {
      await prisma.$transaction(
        orderedCategories.map((name, index) =>
          (prisma as any).categoryOrder.upsert({
            where: { name },
            update: { sortOrder: index },
            create: { name, sortOrder: index },
          })
        )
      );
    } else {
      for (let index = 0; index < orderedCategories.length; index++) {
        const name = orderedCategories[index];
        await prisma.$executeRaw`
          INSERT INTO "CategoryOrder" ("id", "name", "sortOrder", "createdAt", "updatedAt")
          VALUES (gen_random_uuid()::text, ${name}, ${index}, NOW(), NOW())
          ON CONFLICT ("name") DO UPDATE SET "sortOrder" = ${index}, "updatedAt" = NOW()
        `;
      }
    }

    invalidateCategoriesMemoryCache();
    invalidateProductsMemoryCache();
    try {
      (revalidateTag as any)('categories', 'max');
      (revalidateTag as any)('products', 'max');
    } catch {}
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true };
  } catch (err: any) {
    throw new Error(`Failed to update category order: ${err?.message || 'Database transaction error'}`);
  }
}

export async function renameCategory(
  oldName: string,
  newName: string,
  newNameGu?: string | null,
  filterGroup?: string | null,
  filterGroupGu?: string | null
) {
  await requireAdmin();

  if (!newName || !newName.trim()) {
    throw new Error('Category name cannot be empty');
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    const targetName = newName.trim();
    store.products.forEach((p) => {
      if ((p.category || '').toLowerCase() === oldName.toLowerCase()) {
        p.category = targetName;
      }
    });
    if (newNameGu?.trim()) {
      store.categoryGuMap[targetName] = newNameGu.trim();
    }
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true, name: targetName, nameGu: newNameGu?.trim() || null };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  const trimmedNewName = newName.trim();
  const trimmedNameGu = newNameGu !== undefined ? (newNameGu?.trim() || null) : undefined;
  const trimmedFilterGroup = filterGroup !== undefined ? (filterGroup?.trim() || null) : undefined;
  const trimmedFilterGroupGu = filterGroupGu !== undefined ? (filterGroupGu?.trim() || null) : undefined;

  try {
    // 1. Update all products under this category to the new category name
    let updateCount = 0;
    if (oldName !== trimmedNewName) {
      const updateResult = await prisma.product.updateMany({
        where: {
          OR: [
            { category: oldName },
            { category: { equals: oldName, mode: 'insensitive' } },
          ],
        },
        data: { category: trimmedNewName },
      });
      updateCount = updateResult.count;
    }

    // 2. Update category order record (both name and nameGu)
    try {
      if ((prisma as any).categoryOrder) {
        const existing = await (prisma as any).categoryOrder.findFirst({
          where: {
            OR: [
              { name: oldName },
              { name: trimmedNewName },
            ],
          },
        });

        const updateData: any = { name: trimmedNewName };
        if (trimmedNameGu !== undefined) {
          updateData.nameGu = trimmedNameGu;
        }
        if (trimmedFilterGroup !== undefined) {
          updateData.filterGroup = trimmedFilterGroup;
        }
        if (trimmedFilterGroupGu !== undefined) {
          updateData.filterGroupGu = trimmedFilterGroupGu;
        }

        if (existing) {
          await (prisma as any).categoryOrder.update({
            where: { id: existing.id },
            data: updateData,
          });
        } else {
          await (prisma as any).categoryOrder.create({
            data: {
              name: trimmedNewName,
              nameGu: trimmedNameGu ?? null,
              filterGroup: trimmedFilterGroup ?? null,
              filterGroupGu: trimmedFilterGroupGu ?? null,
              sortOrder: 999,
            },
          });
        }
      } else {
        if (trimmedNameGu !== undefined) {
          await prisma.$executeRaw`
            UPDATE "CategoryOrder"
            SET "name" = ${trimmedNewName}, "nameGu" = ${trimmedNameGu}, "updatedAt" = NOW()
            WHERE "name" = ${oldName} OR "name" = ${trimmedNewName}
          `;
        } else {
          await prisma.$executeRaw`
            UPDATE "CategoryOrder"
            SET "name" = ${trimmedNewName}, "updatedAt" = NOW()
            WHERE "name" = ${oldName}
          `;
        }
      }
    } catch (catOrderErr) {
      console.warn('CategoryOrder update notice:', catOrderErr);
    }

    invalidateCategoriesMemoryCache();
    invalidateProductsMemoryCache();
    try {
      (revalidateTag as any)('categories', 'max');
      (revalidateTag as any)('products', 'max');
    } catch {}
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return {
      success: true,
      oldName,
      name: trimmedNewName,
      nameGu: trimmedNameGu,
      updatedCount: updateCount,
    };
  } catch (err: any) {
    throw new Error(`Failed to rename category: ${err?.message || 'Database error'}`);
  }
}

export async function saveCategoryGujaratiName(
  categoryKey: string,
  newGujaratiName: string
) {
  await requireAdmin();

  const trimmedGu = (newGujaratiName || '').trim();
  if (!trimmedGu) {
    throw new Error('Category name cannot be empty');
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    store.categoryGuMap[categoryKey] = trimmedGu;
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true, categoryKey, nameGu: trimmedGu, newKey: categoryKey };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  try {
    const isOriginalGu = /[\u0A80-\u0AFF]/.test(categoryKey);
    if (isOriginalGu && categoryKey !== trimmedGu) {
      await prisma.product.updateMany({
        where: {
          OR: [
            { category: categoryKey },
            { category: { equals: categoryKey, mode: 'insensitive' } },
          ],
        },
        data: { category: trimmedGu },
      });
    }

    if ((prisma as any).categoryOrder) {
      const existing = await (prisma as any).categoryOrder.findFirst({
        where: {
          OR: [
            { name: categoryKey },
            { nameGu: categoryKey },
          ],
        },
      });

      if (existing) {
        await (prisma as any).categoryOrder.update({
          where: { id: existing.id },
          data: {
            name: isOriginalGu ? trimmedGu : existing.name,
            nameGu: trimmedGu,
          },
        });
      } else {
        await (prisma as any).categoryOrder.create({
          data: {
            name: isOriginalGu ? trimmedGu : categoryKey,
            nameGu: trimmedGu,
            sortOrder: 999,
          },
        });
      }
    } else {
      await prisma.$executeRaw`
        INSERT INTO "CategoryOrder" ("id", "name", "nameGu", "sortOrder", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, ${categoryKey}, ${trimmedGu}, 999, NOW(), NOW())
        ON CONFLICT ("name") DO UPDATE SET "nameGu" = ${trimmedGu}, "updatedAt" = NOW()
      `;
    }

    invalidateCategoriesMemoryCache();
    invalidateProductsMemoryCache();
    try {
      (revalidateTag as any)('categories', 'max');
      (revalidateTag as any)('products', 'max');
    } catch {}
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');

    return {
      success: true,
      categoryKey,
      nameGu: trimmedGu,
      newKey: isOriginalGu ? trimmedGu : categoryKey,
    };
  } catch (err: any) {
    throw new Error(`Failed to save category name: ${err?.message || 'Database error'}`);
  }
}

export async function createCategory(name: string, nameGu?: string | null) {
  await requireAdmin();

  const trimmedName = (name || '').trim();
  if (!trimmedName) {
    throw new Error('Category name cannot be empty');
  }
  const trimmedNameGu = (nameGu || '').trim() || null;

  if (isDummyMode()) {
    const store = getDummyStore();
    if (trimmedNameGu) {
      store.categoryGuMap[trimmedName] = trimmedNameGu;
    } else if (!store.categoryGuMap[trimmedName]) {
      store.categoryGuMap[trimmedName] = trimmedName;
    }
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true, name: trimmedName, nameGu: trimmedNameGu };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  try {
    if ((prisma as any).categoryOrder) {
      const existing = await (prisma as any).categoryOrder.findFirst({
        where: {
          OR: [
            { name: trimmedName },
            { name: { equals: trimmedName, mode: 'insensitive' } },
          ],
        },
      });
      if (existing) {
        throw new Error(`Category "${trimmedName}" already exists.`);
      }

      const maxOrderRecord = await (prisma as any).categoryOrder.findFirst({
        orderBy: { sortOrder: 'desc' },
        select: { sortOrder: true },
      });
      const nextOrder = (maxOrderRecord?.sortOrder ?? -1) + 1;

      const created = await (prisma as any).categoryOrder.create({
        data: {
          name: trimmedName,
          nameGu: trimmedNameGu,
          sortOrder: nextOrder,
        },
      });

      invalidateCategoriesMemoryCache();
      invalidateProductsMemoryCache();
      try {
        (revalidateTag as any)('categories', 'max');
        (revalidateTag as any)('products', 'max');
      } catch {}
      revalidatePath('/', 'layout');
      revalidatePath('/owner', 'layout');

      return {
        success: true,
        category: {
          name: created.name,
          nameGu: created.nameGu,
          sortOrder: created.sortOrder,
        },
      };
    } else {
      await prisma.$executeRaw`
        INSERT INTO "CategoryOrder" ("id", "name", "nameGu", "sortOrder", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, ${trimmedName}, ${trimmedNameGu}, 999, NOW(), NOW())
      `;
      invalidateCategoriesMemoryCache();
      invalidateProductsMemoryCache();
      revalidatePath('/', 'layout');
      revalidatePath('/owner', 'layout');
      return {
        success: true,
        category: {
          name: trimmedName,
          nameGu: trimmedNameGu,
          sortOrder: 999,
        },
      };
    }
  } catch (err: any) {
    throw new Error(`Failed to create category: ${err?.message || 'Database error'}`);
  }
}

export async function getCategoryFullDetailsAction(): Promise<{
  guMap: Record<string, string>;
  filterGroupMap: Record<string, string>;
  filterGroupGuMap: Record<string, string>;
}> {
  await requireAdmin();
  if (isDummyMode()) {
    return {
      guMap: { ...getDummyStore().categoryGuMap },
      filterGroupMap: {},
      filterGroupGuMap: {},
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { guMap: {}, filterGroupMap: {}, filterGroupGuMap: {} };
  }

  try {
    if ((prisma as any).categoryOrder) {
      const records = await (prisma as any).categoryOrder.findMany({
        select: { name: true, nameGu: true, filterGroup: true, filterGroupGu: true },
      });
      const guMap: Record<string, string> = {};
      const filterGroupMap: Record<string, string> = {};
      const filterGroupGuMap: Record<string, string> = {};
      records.forEach((r: any) => {
        if (r.name && r.nameGu && r.nameGu.trim()) {
          guMap[r.name] = r.nameGu.trim();
        }
        if (r.name && r.filterGroup && r.filterGroup.trim()) {
          const fg = r.filterGroup.trim();
          filterGroupMap[r.name] = fg;
          if (r.filterGroupGu && r.filterGroupGu.trim() && !filterGroupGuMap[fg]) {
            filterGroupGuMap[fg] = r.filterGroupGu.trim();
          }
        }
      });
      return { guMap, filterGroupMap, filterGroupGuMap };
    }
    return { guMap: {}, filterGroupMap: {}, filterGroupGuMap: {} };
  } catch (err) {
    console.error('Failed to get category full details:', err);
    return { guMap: {}, filterGroupMap: {}, filterGroupGuMap: {} };
  }
}

export async function getCategoryDetailsAction(): Promise<Record<string, string>> {
  await requireAdmin();
  if (isDummyMode()) {
    return { ...getDummyStore().categoryGuMap };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return {};
  }

  try {
    if ((prisma as any).categoryOrder) {
      const records = await (prisma as any).categoryOrder.findMany({
        select: { name: true, nameGu: true },
      });
      const map: Record<string, string> = {};
      records.forEach((r: any) => {
        if (r.name && r.nameGu && r.nameGu.trim()) {
          map[r.name] = r.nameGu.trim();
        }
      });
      return map;
    }
    return {};
  } catch (err) {
    console.error('Failed to get category details:', err);
    return {};
  }
}

export async function deleteCategory(categoryName: string) {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    store.products.forEach((p) => {
      if ((p.category || '').toLowerCase() === categoryName.toLowerCase()) {
        p.category = 'Other';
      }
    });
    delete store.categoryGuMap[categoryName];
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  try {
    // Reassign products to 'Other'
    await prisma.product.updateMany({
      where: {
        OR: [
          { category: categoryName },
          { category: { equals: categoryName, mode: 'insensitive' } },
        ]
      },
      data: { category: 'Other' },
    });

    try {
      if ((prisma as any).categoryOrder) {
        await (prisma as any).categoryOrder.deleteMany({
          where: { name: categoryName },
        });
      } else {
        await prisma.$executeRaw`
          DELETE FROM "CategoryOrder" WHERE "name" = ${categoryName}
        `;
      }
    } catch {
      // Ignore if order record doesn't exist yet
    }

    invalidateCategoriesMemoryCache();
    invalidateProductsMemoryCache();
    try {
      (revalidateTag as any)('categories', 'max');
      (revalidateTag as any)('products', 'max');
      (revalidateTag as any)('owner-metrics', 'max');
    } catch {}
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true };
  } catch (err: any) {
    throw new Error(`Failed to delete category: ${err?.message || 'Database error'}`);
  }
}

export async function toggleCategoryProductsStatus(categoryName: string, active: boolean) {
  await requireAdmin();
  if (isDummyMode()) {
    const store = getDummyStore();
    let count = 0;
    store.products.forEach((p) => {
      if ((p.category || '').toLowerCase() === categoryName.toLowerCase()) {
        p.isActive = active;
        count++;
      }
    });
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true, count };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  try {
    const res = await prisma.product.updateMany({
      where: {
        OR: [
          { category: categoryName },
          { category: { equals: categoryName, mode: 'insensitive' } },
        ],
      },
      data: { isActive: active },
    });

    invalidateCategoriesMemoryCache();
    invalidateProductsMemoryCache();
    try {
      (revalidateTag as any)('categories', 'max');
      (revalidateTag as any)('products', 'max');
      (revalidateTag as any)('owner-metrics', 'max');
    } catch {}
    revalidatePath('/', 'layout');
    revalidatePath('/owner', 'layout');
    return { success: true, count: res.count };
  } catch (err: any) {
    throw new Error(`Failed to ${active ? 'activate' : 'deactivate'} category products: ${err?.message || 'Database error'}`);
  }
}

export async function getCategoryProductStats() {
  await requireAdmin();
  if (isDummyMode()) {
    const stats: Record<string, { total: number; active: number }> = {};
    getDummyStore().products.forEach((p) => {
      const cat = p.category || 'Other';
      if (!stats[cat]) stats[cat] = { total: 0, active: 0 };
      stats[cat].total += 1;
      if (p.isActive) stats[cat].active += 1;
    });
    return stats;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return {};
  }

  try {
    const products = await prisma.product.findMany({
      select: { category: true, isActive: true },
    });

    const stats: Record<string, { total: number; active: number }> = {};

    products.forEach((p) => {
      const cat = p.category || 'Other';
      if (!stats[cat]) {
        stats[cat] = { total: 0, active: 0 };
      }
      stats[cat].total += 1;
      if (p.isActive) {
        stats[cat].active += 1;
      }
    });

    return stats;
  } catch (err: any) {
    console.error('Failed to fetch category product stats:', err);
    return {};
  }
}
