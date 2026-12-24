import type { MetadataRoute } from 'next';
import { getShopSettings } from '@/lib/shopSettingsServer';

export const dynamic = 'force-static';
export const revalidate = 86400;

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const shop = await getShopSettings();
  return {
    name: shop.shopNameEn || 'General Shop',
    short_name: shop.shortNameEn || shop.shopNameEn || 'Shop',
    description:
      shop.taglineEn || `${shop.shopNameEn} — Store & Catalog`,
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#1d4ed8',
    icons: [
      {
        src: '/logo.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
