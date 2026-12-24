'use client';

import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatLocationLabel, getLocalizedShopField } from '@/lib/shopSettings';
import { Package, Layers, Boxes, Tag, MapPin } from 'lucide-react';

export interface HeroMetrics {
  products: number;
  categories: number;
  variants: number;
  brands: number;
}

export default function HeroSection({ metrics }: { metrics: HeroMetrics }) {
  const { lang, t } = useLanguage();
  const shop = useShopSettings();

  const shopName = getLocalizedShopField(shop, lang);
  const tagline = getLocalizedShopField(shop.taglineEn, shop.taglineGu, lang, t('wholesaleTag'));
  const locationLabel = formatLocationLabel(shop);
  const mapLink = shop.mapLink?.trim();

  const productsCount = metrics?.products ?? 0;
  const categoriesCount = metrics?.categories ?? 0;
  const variantsCount = metrics?.variants ?? 0;
  const brandsCount = metrics?.brands ?? 0;

  return (
    <section className="w-full bg-gradient-to-b from-blue-50/40 via-white to-white py-2 md:py-2 border-b border-slate-100 font-sans">
      <div className="w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 md:px-8 lg:px-11 xl:px-12 2xl:px-14">
        {/* =========================================================================
            1. MOBILE VIEW (< md): Wholesale Supplier, Name, Rajkot Gujarat, Metrics
           ========================================================================= */}
        <div className="md:hidden text-center max-w-xl mx-auto py-1">
          {/* Wholesale Trust Badge */}
          <div className="flex justify-center mb-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200/90 px-3 py-1 text-[11px] font-bold leading-[1.45] text-blue-700 tracking-wide shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
              <span>{tagline}</span>
            </span>
          </div>

          {/* Business Title */}
          <h1 className="text-2xl font-black tracking-tight text-slate-950 leading-[1.4] py-0.5">
            {shopName}
          </h1>

          {/* Location Below Name */}
          {locationLabel && (
            <div className="flex items-center justify-center gap-1 mt-0.5 text-xs font-semibold text-slate-500">
              <MapPin className="h-3 w-3 text-blue-600 shrink-0" />
              <span>{locationLabel}</span>
            </div>
          )}

          {/* 4 Metrics / Statistics Cards */}
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            {/* 1. Total Products */}
            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="p-1 rounded-lg bg-blue-50 text-blue-700 mb-0.5">
                <Package className="h-3.5 w-3.5 stroke-[2.2]" />
              </div>
              <span className="text-sm sm:text-base font-black text-slate-950 tracking-tight tabular-nums leading-[1.3]">
                {productsCount}
              </span>
              <span className="text-[10.5px] font-bold text-slate-600 leading-[1.45] mt-0.5 whitespace-nowrap">
                {lang === 'gu' ? 'પ્રોડક્ટ્સ' : 'Products'}
              </span>
            </div>

            {/* 2. Categories */}
            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="p-1 rounded-lg bg-indigo-50 text-indigo-700 mb-0.5">
                <Layers className="h-3.5 w-3.5 stroke-[2.2]" />
              </div>
              <span className="text-sm sm:text-base font-black text-slate-950 tracking-tight tabular-nums leading-[1.3]">
                {categoriesCount}
              </span>
              <span className="text-[10.5px] font-bold text-slate-600 leading-[1.45] mt-0.5 whitespace-nowrap">
                {lang === 'gu' ? 'કેટેગરી' : 'Categories'}
              </span>
            </div>

            {/* 3. Available Variants */}
            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="p-1 rounded-lg bg-emerald-50 text-emerald-700 mb-0.5">
                <Boxes className="h-3.5 w-3.5 stroke-[2.2]" />
              </div>
              <span className="text-sm sm:text-base font-black text-slate-950 tracking-tight tabular-nums leading-[1.3]">
                {variantsCount}
              </span>
              <span className="text-[10.5px] font-bold text-slate-600 leading-[1.45] mt-0.5 whitespace-nowrap">
                {lang === 'gu' ? 'વેરિઅન્ટ' : 'Variants'}
              </span>
            </div>

            {/* 4. Brands */}
            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="p-1 rounded-lg bg-amber-50 text-amber-700 mb-0.5">
                <Tag className="h-3.5 w-3.5 stroke-[2.2]" />
              </div>
              <span className="text-sm sm:text-base font-black text-slate-950 tracking-tight tabular-nums leading-[1.3]">
                {brandsCount}
              </span>
              <span className="text-[10.5px] font-bold text-slate-600 leading-[1.45] mt-0.5 whitespace-nowrap">
                {lang === 'gu' ? 'બ્રાન્ડ્સ' : 'Brands'}
              </span>
            </div>
          </div>
        </div>

        {/* =========================================================================
            2. DESKTOP VIEW (md+): Sleek Identity Bar (Tag + Location on left + 4-col metrics on right)
           ========================================================================= */}
        <div className="hidden md:flex items-center justify-between gap-6 py-1.5">
          {/* Left: Wholesale Tag & Location */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl bg-blue-50/95 border border-blue-200/90 px-3.5 py-1.5 text-xs font-extrabold text-blue-700 tracking-wide shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
              <span>{tagline}</span>
            </div>

            {locationLabel && (
              mapLink ? (
                <a
                  href={mapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200/90 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:text-blue-700 hover:border-blue-300 transition-colors shadow-2xs"
                  title="Open shop location in Google Maps"
                >
                  <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span>{locationLabel}</span>
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200/90 px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs">
                  <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span>{locationLabel}</span>
                </span>
              )
            )}
          </div>

          {/* Right: Proper Equal-Column 4-Card Metrics Matrix */}
          <div className="grid grid-cols-4 divide-x divide-slate-200/90 rounded-2xl bg-white border border-slate-200/90 shadow-2xs py-2 shrink-0 min-w-[440px] lg:min-w-[480px]">
            {/* Products */}
            <div className="flex items-center justify-center gap-2.5 px-4">
              <div className="p-1.5 rounded-lg bg-blue-50 text-blue-700 shrink-0">
                <Package className="h-4 w-4 stroke-[2.2]" />
              </div>
              <div className="text-left">
                <div className="text-base font-black text-slate-950 tracking-tight leading-none tabular-nums">
                  {productsCount}
                </div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1">
                  {lang === 'gu' ? 'પ્રોડક્ટ્સ' : 'Products'}
                </div>
              </div>
            </div>

            {/* Categories */}
            <div className="flex items-center justify-center gap-2.5 px-4">
              <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 shrink-0">
                <Layers className="h-4 w-4 stroke-[2.2]" />
              </div>
              <div className="text-left">
                <div className="text-base font-black text-slate-950 tracking-tight leading-none tabular-nums">
                  {categoriesCount}
                </div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1">
                  {lang === 'gu' ? 'કેટેગરી' : 'Categories'}
                </div>
              </div>
            </div>

            {/* Variants */}
            <div className="flex items-center justify-center gap-2.5 px-4">
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
                <Boxes className="h-4 w-4 stroke-[2.2]" />
              </div>
              <div className="text-left">
                <div className="text-base font-black text-slate-950 tracking-tight leading-none tabular-nums">
                  {variantsCount}
                </div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1">
                  {lang === 'gu' ? 'વેરિઅન્ટ્સ' : 'Variants'}
                </div>
              </div>
            </div>

            {/* Brands */}
            <div className="flex items-center justify-center gap-2.5 px-4">
              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-700 shrink-0">
                <Tag className="h-4 w-4 stroke-[2.2]" />
              </div>
              <div className="text-left">
                <div className="text-base font-black text-slate-950 tracking-tight leading-none tabular-nums">
                  {brandsCount}
                </div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1">
                  {lang === 'gu' ? 'બ્રાન્ડ્સ' : 'Brands'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
