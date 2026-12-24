import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from '@/lib/shopSettings';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export const SHOP_SETTINGS_CACHE_TAG = 'shop-settings';

function normalizeRow(row: Record<string, unknown> | null): ShopSettingsData {
  if (!row) return { ...DEFAULT_SHOP_SETTINGS };
  return {
    id: String(row.id || 'default'),
    shopNameEn: String(row.shopNameEn || DEFAULT_SHOP_SETTINGS.shopNameEn),
    shopNameGu: String(row.shopNameGu || row.shopNameEn || DEFAULT_SHOP_SETTINGS.shopNameGu),
    shortNameEn: String(row.shortNameEn || DEFAULT_SHOP_SETTINGS.shortNameEn),
    shortNameGu: String(row.shortNameGu || row.shortNameEn || DEFAULT_SHOP_SETTINGS.shortNameGu),
    billPrefix: String(row.billPrefix || DEFAULT_SHOP_SETTINGS.billPrefix),
    taglineEn: String(row.taglineEn || DEFAULT_SHOP_SETTINGS.taglineEn),
    taglineGu: String(row.taglineGu || DEFAULT_SHOP_SETTINGS.taglineGu),
    ownerNameEn: String(row.ownerNameEn || ''),
    ownerNameGu: String(row.ownerNameGu || ''),
    phone: String(row.phone || ''),
    whatsapp: String(row.whatsapp || ''),
    email: String(row.email || ''),
    addressEn: String(row.addressEn || ''),
    addressGu: String(row.addressGu || ''),
    city: String(row.city || ''),
    state: String(row.state || ''),
    country: String(row.country || 'IN'),
    mapLink: String(row.mapLink || ''),
    mapEmbedUrl: String(row.mapEmbedUrl || ''),
    gstNumber: String(row.gstNumber || ''),
    logoUrl: String(row.logoUrl || DEFAULT_SHOP_SETTINGS.logoUrl),
    invoiceFooterEn: String(row.invoiceFooterEn || DEFAULT_SHOP_SETTINGS.invoiceFooterEn),
    invoiceFooterGu: String(row.invoiceFooterGu || DEFAULT_SHOP_SETTINGS.invoiceFooterGu),
    isConfigured: Boolean(row.isConfigured),
    isDbConfigured: Boolean(process.env.DATABASE_URL?.trim()),
  };
}

const getCachedShopSettings = unstable_cache(
  async (): Promise<ShopSettingsData> => {
    if (!process.env.DATABASE_URL?.trim()) {
      return { ...DEFAULT_SHOP_SETTINGS };
    }
    try {
      const row = await prisma.shopSettings.findUnique({
        where: { id: 'default' },
      });
      return normalizeRow(row as Record<string, unknown> | null);
    } catch {
      return { ...DEFAULT_SHOP_SETTINGS };
    }
  },
  ['shop-settings-default'],
  { revalidate: 60, tags: [SHOP_SETTINGS_CACHE_TAG] }
);

export async function getShopSettings(): Promise<ShopSettingsData> {
  if (isDummyMode()) {
    return { ...getDummyStore().shopSettings, isDbConfigured: false };
  }
  return getCachedShopSettings();
}

export async function getShopSettingsFresh(): Promise<ShopSettingsData> {
  if (isDummyMode()) {
    return { ...getDummyStore().shopSettings };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { ...DEFAULT_SHOP_SETTINGS };
  }
  try {
    const row = await prisma.shopSettings.findUnique({
      where: { id: 'default' },
    });
    return normalizeRow(row as Record<string, unknown> | null);
  } catch {
    return { ...DEFAULT_SHOP_SETTINGS };
  }
}

export async function hasAnyOwner(): Promise<boolean> {
  if (!process.env.DATABASE_URL?.trim()) {
    return false;
  }
  try {
    const count = await prisma.owner.count();
    return count > 0;
  } catch {
    return true;
  }
}
