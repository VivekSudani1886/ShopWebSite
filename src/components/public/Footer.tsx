'use client';

import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getLocalizedShopField } from '@/lib/shopSettings';

export default function Footer() {
  const { lang, t } = useLanguage();
  const shop = useShopSettings();

  const shopName = getLocalizedShopField(shop, lang);
  const tagline = getLocalizedShopField(shop.taglineEn, shop.taglineGu, lang, t('wholesaleSupplier'));
  const address = getLocalizedShopField(shop.addressEn, shop.addressGu, lang) || (lang === 'gu' ? 'દુકાનનું સરનામું અહીં ઉમેરો' : 'Shop address not set yet');
  const ownerName = getLocalizedShopField(shop.ownerNameEn, shop.ownerNameGu, lang) || (lang === 'gu' ? 'દુકાન માલિક' : 'Shop Owner');
  const displayPhone = shop.phone?.trim() || '+91 98765 43210';
  const mapLink = shop.mapLink?.trim();
  const mapEmbedUrl = shop.mapEmbedUrl?.trim();

  return (
    <footer className="hidden md:block bg-white border-t border-gray-200 py-8">
      <div className="w-full max-w-[1720px] mx-auto px-6 md:px-8 lg:px-11 xl:px-12 2xl:px-14">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8 mb-6 border-b border-slate-200 pb-8">
          <div className="text-left flex-1 space-y-2">
            <h3 className="font-extrabold text-slate-800 tracking-tight text-2xl">{shopName}</h3>
            {tagline && (
              <p className="font-semibold text-blue-600 text-sm tracking-wide uppercase">{tagline}</p>
            )}
            <p className="text-slate-600 font-medium mt-4">{address}</p>
            <p className="text-slate-600 font-medium mt-4">{ownerName}</p>
            <p className="text-slate-600 font-medium">
              {t('phoneLabel')}: {displayPhone}
            </p>
            {shop.email && (
              <p className="text-slate-600 font-medium">
                Email: {shop.email}
              </p>
            )}
          </div>
          {mapEmbedUrl && (
            <div className="w-full md:w-1/2 lg:w-1/3">
              {mapLink ? (
                <a
                  href={mapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open this location in Google Maps"
                  className="block"
                >
                  <iframe
                    src={mapEmbedUrl}
                    width="100%"
                    height="200"
                    className="rounded-xl border border-slate-200 shadow-sm"
                    allowFullScreen={true}
                    loading="lazy"
                    title="Google Map Address"
                  ></iframe>
                </a>
              ) : (
                <iframe
                  src={mapEmbedUrl}
                  width="100%"
                  height="200"
                  className="rounded-xl border border-slate-200 shadow-sm"
                  allowFullScreen={true}
                  loading="lazy"
                  title="Google Map Address"
                ></iframe>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 text-xs text-slate-500 font-medium text-center">
          <span>&copy; {new Date().getFullYear()} <strong className="font-bold text-slate-800">{shopName}</strong></span>
        </div>
      </div>
    </footer>
  );
}
