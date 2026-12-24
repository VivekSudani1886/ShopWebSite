'use server';

import prisma, { hasPrismaField } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { uploadImageToCloudinaryOrLocal } from '@/lib/cloudinary';
import { invalidateProductsMemoryCache } from '@/lib/products';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { invalidateCategoriesMemoryCache } from '@/lib/categories';

function parseVariantsFromFormData(formData: FormData) {
  const variantsRaw = formData.get('variants') as string;
  if (!variantsRaw) return [];
  try {
    const parsed = JSON.parse(variantsRaw);
    if (!Array.isArray(parsed)) return [];
    const mapped = parsed.map((v: Record<string, unknown>, idx: number) => {
      const cleanNameGu = typeof v.nameGu === 'string' ? v.nameGu.trim() : '';
      const rawName = typeof v.name === 'string' ? v.name.trim() : String(v.name ?? '').trim();
      const orderNum =
        v.order !== undefined && v.order !== null && v.order !== ''
          ? Number(v.order)
          : idx + 1;
      const isPriceNa =
        Boolean(v.priceNotAvailable) ||
        v.price === null ||
        v.price === undefined ||
        String(v.price).trim() === '' ||
        String(v.price).trim().toUpperCase() === 'N/A';
      return {
        ...v,
        name: rawName || cleanNameGu,
        price: isPriceNa ? null : v.price,
        priceNotAvailable: isPriceNa,
        isActive: v.isActive !== false && v.isActive !== 'false',
        order: isNaN(orderNum) ? idx + 1 : orderNum,
        ...(cleanNameGu ? { nameGu: cleanNameGu } : { nameGu: '' }),
      };
    });
    return mapped.sort((a, b) => Number(a.order) - Number(b.order));
  } catch (e) {
    console.error('Failed to parse variants', e);
    return [];
  }
}

function revalidateProductCaches() {
  invalidateProductsMemoryCache();
  invalidateCategoriesMemoryCache();
  try {
    (revalidateTag as any)('products', 'max');
    (revalidateTag as any)('categories', 'max');
    (revalidateTag as any)('owner-metrics', 'max');
  } catch {}
  revalidatePath('/owner');
}

async function syncCategoryGujaratiName(category: string, categoryGu: string | null) {
  const cleanCat = category?.trim();
  const cleanGu = categoryGu?.trim() || null;
  if (!cleanCat || !cleanGu) return;

  if (hasPrismaField('CategoryOrder', 'nameGu')) {
    await prisma.categoryOrder.upsert({
      where: { name: cleanCat },
      update: { nameGu: cleanGu },
      create: { name: cleanCat, nameGu: cleanGu, sortOrder: 9999 },
    });
  } else {
    await prisma.$executeRaw`
      INSERT INTO "CategoryOrder" ("id", "name", "nameGu", "sortOrder", "createdAt", "updatedAt")
      VALUES (gen_random_uuid()::text, ${cleanCat}, ${cleanGu}, 9999, NOW(), NOW())
      ON CONFLICT ("name") DO UPDATE SET "nameGu" = ${cleanGu}, "updatedAt" = NOW()
    `;
  }
}

async function resolveUploadedImageUrl(rawImageUrl: string, imageFile: File | null): Promise<string> {
  const trimmed = (rawImageUrl || '').trim();
  if (trimmed.startsWith('data:image/')) {
    const match = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (match) {
      const ext = match[1].replace('jpeg', 'jpg').replace('+xml', '');
      const buffer = Buffer.from(match[2], 'base64');
      return await uploadImageToCloudinaryOrLocal(buffer, `product-${Date.now()}.${ext || 'jpg'}`);
    }
  }
  if (imageFile && imageFile.size > 0 && !trimmed) {
    const bytes = await imageFile.arrayBuffer();
    const buffer = Buffer.from(bytes);
    return await uploadImageToCloudinaryOrLocal(buffer, imageFile.name);
  }
  return trimmed;
}

export async function createProduct(formData: FormData) {
  await requireAdmin();

  const rawName = ((formData.get('name') as string) || '').trim();
  const nameGu = ((formData.get('nameGu') as string) || '').trim() || null;
  const name = rawName || nameGu || '';
  const rawCategory = ((formData.get('category') as string) || '').trim();
  const categoryGu = ((formData.get('categoryGu') as string) || '').trim() || null;
  const category = rawCategory || categoryGu || '';
  const description = (formData.get('description') as string) || '';
  const isActive = formData.get('isActive') !== 'false';

  const rawImageUrl = (formData.get('imageUrl') as string) || '';
  const imageFile = formData.get('imageFile') as File | null;
  const variants = parseVariantsFromFormData(formData);

  if (isDummyMode()) {
    const store = getDummyStore();
    const now = new Date().toISOString();
    if (category && categoryGu) {
      store.categoryGuMap[category] = categoryGu;
    }
    const firstPrice =
      Array.isArray(variants) && variants.length > 0 && variants[0]?.price != null
        ? Number(variants[0].price)
        : null;
    store.products.unshift({
      id: `dummy-prod-${Date.now()}`,
      name,
      nameGu,
      category,
      description,
      price: firstPrice,
      imageUrl: rawImageUrl.trim() || '/logo.svg',
      imagePublicId: null,
      variants,
      isActive,
      createdAt: now,
      updatedAt: now,
    });
    revalidatePath('/owner/products');
    revalidatePath('/');
    redirect('/owner/products');
  }

  const [imageUrl] = await Promise.all([
    resolveUploadedImageUrl(rawImageUrl, imageFile),
    category && categoryGu ? syncCategoryGujaratiName(category, categoryGu) : Promise.resolve(),
  ]);

  if (hasPrismaField('Product', 'nameGu')) {
    await prisma.product.create({
      data: {
        name,
        nameGu,
        category,
        description,
        imageUrl,
        variants, // Stored as JSON
        isActive,
      },
    });
  } else {
    const created = await prisma.product.create({
      data: {
        name,
        category,
        description,
        imageUrl,
        variants,
        isActive,
      },
    });
    if (nameGu) {
      await prisma.$executeRaw`
        UPDATE "Product" SET "nameGu" = ${nameGu} WHERE "id" = ${created.id}
      `;
    }
  }

  revalidateProductCaches();
  redirect('/owner');
}

export async function toggleProductStatus(id: string, currentStatus: boolean) {
  await requireAdmin();

  if (isDummyMode()) {
    const prod = getDummyStore().products.find((p) => p.id === id);
    if (prod) {
      prod.isActive = !currentStatus;
      prod.updatedAt = new Date().toISOString();
    }
    revalidatePath('/owner/products');
    revalidatePath('/');
    return;
  }

  await prisma.product.update({
    where: { id },
    data: { isActive: !currentStatus },
  });

  revalidateProductCaches();
}

export async function toggleVariantStatus(
  productId: string,
  variantIndex: number,
  currentStatus: boolean
) {
  await requireAdmin();

  const nextActive = !currentStatus;

  if (isDummyMode()) {
    const prod = getDummyStore().products.find((p) => p.id === productId);
    if (prod && Array.isArray(prod.variants) && prod.variants[variantIndex]) {
      prod.variants[variantIndex].isActive = nextActive;
      prod.updatedAt = new Date().toISOString();
    }
    revalidatePath('/owner/products');
    revalidatePath('/');
    return { success: true, isActive: nextActive };
  }
  const affected = await prisma.$executeRaw`
    UPDATE "Product"
    SET "variants" = jsonb_set(
      "variants"::jsonb,
      ARRAY[${String(variantIndex)}, 'isActive'],
      ${nextActive ? 'true' : 'false'}::jsonb,
      true
    ),
    "updatedAt" = NOW()
    WHERE "id" = ${productId}
      AND jsonb_typeof("variants"::jsonb) = 'array'
      AND jsonb_array_length("variants"::jsonb) > ${variantIndex}
  `;

  if (!affected) {
    throw new Error('Product variants not found');
  }

  invalidateProductsMemoryCache();
  try {
    (revalidateTag as any)('products', 'max');
  } catch {}
  return { success: true, isActive: nextActive };
}

export async function updateProduct(id: string, formData: FormData) {
  await requireAdmin();

  const rawName = ((formData.get('name') as string) || '').trim();
  const nameGu = ((formData.get('nameGu') as string) || '').trim() || null;
  const name = rawName || nameGu || '';
  const rawCategory = ((formData.get('category') as string) || '').trim();
  const categoryGu = ((formData.get('categoryGu') as string) || '').trim() || null;
  const category = rawCategory || categoryGu || '';
  const description = (formData.get('description') as string) || '';
  const isActive = formData.get('isActive') !== 'false';

  const rawImageUrl = (formData.get('imageUrl') as string) || '';
  const imageFile = formData.get('imageFile') as File | null;
  const variants = parseVariantsFromFormData(formData);

  if (isDummyMode()) {
    const store = getDummyStore();
    const prod = store.products.find((p) => p.id === id);
    if (prod) {
      if (category && categoryGu) {
        store.categoryGuMap[category] = categoryGu;
      }
      prod.name = name;
      prod.nameGu = nameGu;
      prod.category = category;
      prod.description = description;
      prod.imageUrl = rawImageUrl.trim() || prod.imageUrl;
      prod.variants = variants;
      prod.isActive = isActive;
      prod.updatedAt = new Date().toISOString();
    }
    revalidatePath('/owner/products');
    revalidatePath('/');
    redirect('/owner/products');
  }

  const [imageUrl] = await Promise.all([
    resolveUploadedImageUrl(rawImageUrl, imageFile),
    category && categoryGu ? syncCategoryGujaratiName(category, categoryGu) : Promise.resolve(),
  ]);

  if (hasPrismaField('Product', 'nameGu')) {
    await prisma.product.update({
      where: { id },
      data: {
        name,
        nameGu,
        category,
        description,
        imageUrl,
        variants,
        isActive,
      },
    });
  } else {
    await prisma.product.update({
      where: { id },
      data: {
        name,
        category,
        description,
        imageUrl,
        variants,
        isActive,
      },
    });
    await prisma.$executeRaw`
      UPDATE "Product" SET "nameGu" = ${nameGu} WHERE "id" = ${id}
    `;
  }

  revalidateProductCaches();
  redirect('/owner');
}

export interface BulkProductPriceUpdate {
  productId: string;
  costPrice?: number | null;
  price?: number | null;
  variantUpdates?: Array<{ index: number; costPrice?: number | null; price?: number | null }>;
}

export async function bulkUpdateProductPricesAction(updates: BulkProductPriceUpdate[]) {
  const user = await requireAdmin();

  if (!Array.isArray(updates) || updates.length === 0) {
    return { success: false, error: 'No price changes to save.' };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    let updatedCount = 0;

    for (const upd of updates) {
      const prod = store.products.find((p) => p.id === upd.productId);
      if (!prod) continue;

      let touched = false;
      const existingCost = store.productCostPrices[upd.productId] || {
        costPrice: null,
        variants: [],
      };
      let nextCostPrice = existingCost.costPrice;
      const nextCostVariants = [...existingCost.variants];

      if (upd.costPrice !== undefined) {
        nextCostPrice =
          upd.costPrice === null || isNaN(upd.costPrice) ? null : Number(upd.costPrice);
        touched = true;
      }
      if (upd.price !== undefined) {
        prod.price = upd.price === null || isNaN(upd.price) ? null : Number(upd.price);
        touched = true;
      }

      if (upd.variantUpdates && upd.variantUpdates.length > 0 && Array.isArray(prod.variants)) {
        const nextVariants = [...(prod.variants as Record<string, unknown>[])];
        for (const vu of upd.variantUpdates) {
          if (vu.index < 0 || vu.index >= nextVariants.length) continue;
          const target = { ...nextVariants[vu.index] };
          if (vu.costPrice !== undefined) {
            const val = vu.costPrice === null || isNaN(vu.costPrice) ? null : Number(vu.costPrice);
            target.costPrice = val;
            while (nextCostVariants.length <= vu.index) {
              nextCostVariants.push({ costPrice: null });
            }
            nextCostVariants[vu.index] = { costPrice: val };
            touched = true;
          }
          if (vu.price !== undefined) {
            if (vu.price === null || isNaN(vu.price)) {
              target.price = null;
              target.priceNotAvailable = true;
            } else {
              target.price = Number(vu.price);
              target.priceNotAvailable = false;
            }
            touched = true;
          }
          nextVariants[vu.index] = target;
        }
        prod.variants = nextVariants as typeof prod.variants;
      }

      if (touched) {
        store.productCostPrices[upd.productId] = {
          costPrice: nextCostPrice,
          variants: nextCostVariants,
        };
        prod.updatedAt = new Date().toISOString();
        updatedCount++;
      }
    }

    revalidateProductCaches();
    revalidatePath('/owner/products');
    revalidatePath('/owner/bulk-update-costing');
    revalidatePath('/owner/profit');
    return { success: true, updatedCount };
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false, error: 'Database is not configured yet.' };
  }

  try {
    const productIds = Array.from(new Set(updates.map((u) => u.productId)));
    const existingProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, price: true, costPrice: true, variants: true },
    });
    const prodMap = new Map(existingProducts.map((p) => [p.id, p]));

    let updatedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const upd of updates) {
        const prod = prodMap.get(upd.productId);
        if (!prod) continue;

        const data: Record<string, unknown> = {};
        if (upd.costPrice !== undefined) {
          data.costPrice =
            upd.costPrice === null || isNaN(upd.costPrice) ? null : Number(upd.costPrice);
        }
        if (upd.price !== undefined) {
          data.price = upd.price === null || isNaN(upd.price) ? null : Number(upd.price);
        }

        if (upd.variantUpdates && upd.variantUpdates.length > 0 && Array.isArray(prod.variants)) {
          const nextVariants = [...(prod.variants as Record<string, unknown>[])];
          for (const vu of upd.variantUpdates) {
            if (vu.index < 0 || vu.index >= nextVariants.length) continue;
            const target = { ...nextVariants[vu.index] };
            if (vu.costPrice !== undefined) {
              target.costPrice =
                vu.costPrice === null || isNaN(vu.costPrice) ? null : Number(vu.costPrice);
            }
            if (vu.price !== undefined) {
              if (vu.price === null || isNaN(vu.price)) {
                target.price = null;
                target.priceNotAvailable = true;
              } else {
                target.price = Number(vu.price);
                target.priceNotAvailable = false;
              }
            }
            nextVariants[vu.index] = target;
          }
          data.variants = nextVariants;
        }

        if (Object.keys(data).length > 0) {
          await tx.product.update({
            where: { id: upd.productId },
            data,
          });
          updatedCount++;
        }
      }

      if (updatedCount > 0) {
        await tx.activityLog.create({
          data: {
            userEmail: user.email || user.username,
            action: 'BULK_UPDATE_PRICES',
            details: { updatedCount },
          },
        });
      }
    });

    revalidateProductCaches();
    revalidatePath('/owner/products');
    revalidatePath('/owner/bulk-update-costing');
    revalidatePath('/owner/profit');
    return { success: true, updatedCount };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save prices';
    console.error('bulkUpdateProductPricesAction error:', error);
    return { success: false, error: message };
  }
}
