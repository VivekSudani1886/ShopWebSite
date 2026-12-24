'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { invalidateProductsMemoryCache } from '@/lib/products';
import { invalidateCategoriesMemoryCache } from '@/lib/categories';

export async function refreshEntireSite() {
  invalidateProductsMemoryCache();
  invalidateCategoriesMemoryCache();
  try {
    (revalidateTag as any)('categories', 'max');
    (revalidateTag as any)('products', 'max');
    (revalidateTag as any)('owner-metrics', 'max');
    (revalidateTag as any)('google-sheets', 'max');
  } catch {}

  revalidatePath('/', 'layout');
  revalidatePath('/products');
  revalidatePath('/catalog/pdf');
  revalidatePath('/owner', 'layout');

  return { success: true, timestamp: Date.now() };
}
