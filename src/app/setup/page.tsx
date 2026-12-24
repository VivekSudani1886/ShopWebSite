import { redirect } from 'next/navigation';
import { getAuthenticatedOwner } from '@/lib/auth';
import { getShopSettingsFresh, hasAnyOwner } from '@/lib/shopSettingsServer';
import SetupClient from './SetupClient';

export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const [ownerExists, currentOwner, settings] = await Promise.all([
    hasAnyOwner(),
    getAuthenticatedOwner(),
    getShopSettingsFresh(),
  ]);

  if (ownerExists) {
    if (currentOwner) {
      redirect('/owner/settings');
    }
    redirect('/login');
  }

  return <SetupClient initialData={settings} />;
}
