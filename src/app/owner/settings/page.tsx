import { requireAdmin } from '@/lib/auth';
import { getShopSettingsFresh } from '@/lib/shopSettingsServer';
import ShopSettingsPageClient from './ShopSettingsPageClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const shop = await getShopSettingsFresh();
  return {
    title: `Shop Settings | ${shop.shopNameEn}`,
  };
}

export default async function OwnerSettingsPage() {
  await requireAdmin();
  const settings = await getShopSettingsFresh();

  return <ShopSettingsPageClient initialData={settings} />;
}
