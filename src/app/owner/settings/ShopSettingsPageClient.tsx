'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import ShopSettingsForm, { type ShopFormValues } from '@/components/owner/ShopSettingsForm';
import type { ShopSettingsData } from '@/lib/shopSettings';
import { saveShopSettingsDummyAction } from '@/app/owner/settings/actions';

export default function ShopSettingsPageClient({
  initialData,
}: {
  initialData: ShopSettingsData;
}) {
  const router = useRouter();

  const handleSave = async (values: ShopFormValues) => {
    if (!initialData.isDbConfigured) {
      const result = await saveShopSettingsDummyAction(values);
      if (!result.success) {
        toast.error(result.error || 'Failed to update shop settings.');
        return;
      }
      toast.success('Shop settings saved in preview mode!');
      router.refresh();
      return;
    }

    const res = await fetch('/api/owner/shop-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || 'Failed to update shop settings.');
      return;
    }

    toast.success('Shop settings saved! All headers and invoices will now use the updated details.');
    router.refresh();
  };

  return (
    <div className="w-full space-y-4">
      <ShopSettingsForm initialData={initialData} onSubmitValues={handleSave} />
    </div>
  );
}
