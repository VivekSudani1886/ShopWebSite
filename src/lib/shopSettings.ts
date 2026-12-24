import type { Language } from '@/lib/translations';

export interface ShopSettingsData {
  id: string;
  shopNameEn: string;
  shopNameGu: string;
  shortNameEn: string;
  shortNameGu: string;
  billPrefix: string;
  taglineEn: string;
  taglineGu: string;
  ownerNameEn: string;
  ownerNameGu: string;
  phone: string;
  whatsapp: string;
  email: string;
  addressEn: string;
  addressGu: string;
  city: string;
  state: string;
  country: string;
  mapLink: string;
  mapEmbedUrl: string;
  gstNumber: string;
  logoUrl: string;
  invoiceFooterEn: string;
  invoiceFooterGu: string;
  isConfigured: boolean;
  isDbConfigured?: boolean;
}

export const DEFAULT_SHOP_SETTINGS: ShopSettingsData = {
  id: 'default',
  shopNameEn: process.env.NEXT_PUBLIC_SHOP_NAME || 'General Shop',
  shopNameGu: process.env.NEXT_PUBLIC_SHOP_NAME_GU || 'જનરલ શોપ',
  shortNameEn: process.env.NEXT_PUBLIC_SHOP_SHORT_NAME || 'Shop',
  shortNameGu: process.env.NEXT_PUBLIC_SHOP_SHORT_NAME_GU || 'શોપ',
  billPrefix: process.env.NEXT_PUBLIC_BILL_PREFIX || 'BILL',
  taglineEn: process.env.NEXT_PUBLIC_SHOP_TAGLINE || 'General Store & Catalog',
  taglineGu: process.env.NEXT_PUBLIC_SHOP_TAGLINE_GU || 'જનરલ સ્ટોર અને કેટલોગ',
  ownerNameEn: process.env.NEXT_PUBLIC_OWNER_NAME || 'Shop Owner',
  ownerNameGu: process.env.NEXT_PUBLIC_OWNER_NAME_GU || 'દુકાન માલિક',
  phone: process.env.NEXT_PUBLIC_SHOP_PHONE || '',
  whatsapp: process.env.NEXT_PUBLIC_SHOP_WHATSAPP || '',
  email: process.env.NEXT_PUBLIC_SHOP_EMAIL || '',
  addressEn: process.env.NEXT_PUBLIC_SHOP_ADDRESS || '',
  addressGu: process.env.NEXT_PUBLIC_SHOP_ADDRESS_GU || '',
  city: process.env.NEXT_PUBLIC_SHOP_CITY || '',
  state: process.env.NEXT_PUBLIC_SHOP_STATE || '',
  country: process.env.NEXT_PUBLIC_SHOP_COUNTRY || 'IN',
  mapLink: process.env.NEXT_PUBLIC_SHOP_MAP_LINK || '',
  mapEmbedUrl: process.env.NEXT_PUBLIC_SHOP_MAP_EMBED_URL || '',
  gstNumber: process.env.NEXT_PUBLIC_SHOP_GST || '',
  logoUrl: process.env.NEXT_PUBLIC_SHOP_LOGO_URL || '/logo.svg',
  invoiceFooterEn: 'Thank you for your business!',
  invoiceFooterGu: 'તમારા વ્યવહાર બદલ આભાર!',
  isConfigured: false,
  isDbConfigured: false,
};

export function getLocalizedShopField(
  shop: Pick<ShopSettingsData, 'shopNameEn' | 'shopNameGu'>,
  lang: Language
): string;
export function getLocalizedShopField(
  enValue: string | null | undefined,
  guValue: string | null | undefined,
  lang: Language,
  fallback?: string
): string;
export function getLocalizedShopField(
  arg1: Pick<ShopSettingsData, 'shopNameEn' | 'shopNameGu'> | string | null | undefined,
  arg2: Language | string | null | undefined,
  arg3?: Language,
  arg4: string = ''
): string {
  if (typeof arg1 === 'object' && arg1 !== null) {
    const lang = arg2 as Language;
    return lang === 'gu'
      ? arg1.shopNameGu?.trim() || arg1.shopNameEn?.trim() || DEFAULT_SHOP_SETTINGS.shopNameEn
      : arg1.shopNameEn?.trim() || arg1.shopNameGu?.trim() || DEFAULT_SHOP_SETTINGS.shopNameEn;
  }
  const enVal = typeof arg1 === 'string' ? arg1.trim() : '';
  const guVal = typeof arg2 === 'string' ? arg2.trim() : '';
  const lang = arg3 || 'en';
  if (lang === 'gu') {
    return guVal || enVal || arg4;
  }
  return enVal || guVal || arg4;
}

export function formatTelHref(phone?: string | null): string {
  const cleaned = (phone || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '#';
}

export function formatWhatsAppHref(whatsappOrPhone?: string | null): string {
  const digits = (whatsappOrPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

export function formatLocationLabel(shop: Pick<ShopSettingsData, 'city' | 'state'>): string {
  return [shop.city?.trim(), shop.state?.trim()].filter(Boolean).join(', ');
}
