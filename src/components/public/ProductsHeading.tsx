'use client';

import { useLanguage } from '@/components/LanguageProvider';

export default function ProductsHeading({ count }: { count: number }) {
  const { t } = useLanguage();

  return (
    <div 
      id="products-heading" 
      className="mb-2 sm:mb-2.5 flex items-center justify-between border-b border-slate-100 pb-1.5 pt-0.5 transition-all scroll-mt-36"
    >
      <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-800 leading-[1.45] py-0.5">{t('products')}</h2>
      <span className="font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-full text-xs border border-slate-200 shadow-2xs leading-[1.45]">
        {count} {t('items')}
      </span>
    </div>
  );
}
