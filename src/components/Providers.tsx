'use client';

import { LanguageProvider } from '@/components/LanguageProvider';
import { ShopSettingsProvider } from '@/components/ShopSettingsProvider';
import { CartProvider } from '@/context/CartContext';
import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from '@/lib/shopSettings';
import { Toaster } from 'sonner';
import { ReactNode } from 'react';

export default function Providers({
  children,
  shopSettings = DEFAULT_SHOP_SETTINGS,
}: {
  children: ReactNode;
  shopSettings?: ShopSettingsData;
}) {
  return (
    <ShopSettingsProvider settings={shopSettings}>
      <LanguageProvider>
        <CartProvider>
          {children}
          <Toaster position="top-center" richColors closeButton />
        </CartProvider>
      </LanguageProvider>
    </ShopSettingsProvider>
  );
}
