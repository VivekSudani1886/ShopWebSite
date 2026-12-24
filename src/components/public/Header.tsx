import { getAuthenticatedOwner } from '@/lib/auth';
import { getPortalSessionWithReason } from '@/lib/customerPortalAuth';
import { getShopSettings } from '@/lib/shopSettingsServer';
import HeaderClient from './HeaderClient';

interface HeaderProps {
  shopName?: string;
  shopLogoUrl?: string;
  isLoggedIn?: boolean;
}

export default async function Header({
  shopName,
  shopLogoUrl,
  isLoggedIn: propIsLoggedIn,
}: HeaderProps) {
  const [shop, owner, portalSession] = await Promise.all([
    getShopSettings(),
    propIsLoggedIn !== undefined
      ? Promise.resolve(null)
      : getAuthenticatedOwner().catch(() => null),
    getPortalSessionWithReason().catch(() => ({
      customer: null,
      invalidReason: null,
    })),
  ]);

  const isLoggedIn =
    propIsLoggedIn !== undefined ? propIsLoggedIn : Boolean(owner);
  const isCustomerLoggedIn = Boolean(
    portalSession.customer && portalSession.invalidReason === null
  );

  return (
    <HeaderClient
      shopName={shopName || shop.shopNameEn}
      shopLogoUrl={shopLogoUrl || shop.logoUrl || '/logo.png'}
      isLoggedIn={isLoggedIn}
      isCustomerLoggedIn={isCustomerLoggedIn}
    />
  );
}
