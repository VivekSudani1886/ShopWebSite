'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import type { ShopFormValues } from '@/components/owner/ShopSettingsForm';

export async function saveShopSettingsDummyAction(values: ShopFormValues) {
  await requireAdmin();
  if (!isDummyMode()) {
    return { success: false, error: 'Use API route when database is connected.' };
  }

  const store = getDummyStore();
  store.shopSettings = {
    ...store.shopSettings,
    ...values,
    isConfigured: true,
    isDbConfigured: false,
  };

  revalidatePath('/');
  revalidatePath('/owner');
  revalidatePath('/owner/settings');
  return { success: true };
}
