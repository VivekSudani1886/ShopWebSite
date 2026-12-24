'use client';

import { createContext, useContext, ReactNode } from 'react';
import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from '@/lib/shopSettings';

const ShopSettingsContext = createContext<ShopSettingsData>(DEFAULT_SHOP_SETTINGS);

export function ShopSettingsProvider({
  settings,
  children,
}: {
  settings: ShopSettingsData;
  children: ReactNode;
}) {
  return (
    <ShopSettingsContext.Provider value={settings}>
      {children}
    </ShopSettingsContext.Provider>
  );
}

export function useShopSettings(): ShopSettingsData {
  return useContext(ShopSettingsContext);
}
