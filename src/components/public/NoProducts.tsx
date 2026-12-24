'use client';

import { Suspense } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import { PackageSearch, RotateCcw, SearchX } from 'lucide-react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';

function NoProductsContent() {
  const { t, lang } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const search = searchParams.get('search');
  const category = searchParams.get('category');

  const hasFilters = Boolean(search || category);

  const handleClearFilters = () => {
    router.push(pathname, { scroll: false });
  };

  return (
    <div className="flex flex-col items-center justify-center bg-white rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/80 py-10 sm:py-16 px-4 sm:px-6 text-center max-w-xl mx-auto my-3 sm:my-6">
      <div className="h-14 w-14 sm:h-20 sm:w-20 rounded-2xl bg-blue-50 border border-blue-100/80 flex items-center justify-center mb-3 sm:mb-4 text-blue-600 shadow-2xs">
        {search ? (
          <SearchX className="h-7 w-7 sm:h-10 sm:w-10 text-blue-600 stroke-[1.75]" />
        ) : (
          <PackageSearch className="h-7 w-7 sm:h-10 sm:w-10 text-blue-600 stroke-[1.75]" />
        )}
      </div>

      <h3 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight mb-1.5 sm:mb-2">
        {hasFilters
          ? (lang === 'gu' ? 'કોઈ પરિણામ મળ્યું નથી' : 'No products found')
          : t('noProducts')}
      </h3>

      <div className="text-sm sm:text-base text-slate-600 max-w-md mb-6 leading-relaxed">
        {search ? (
          <p>
            {lang === 'gu' ? (
              <>
                <strong className="text-slate-900 font-bold">&quot;{search}&quot;</strong> માટે કોઈ પરિણામ મળ્યું નથી. જોડણી તપાસો અથવા અન્ય નામથી શોધો.
              </>
            ) : (
              <>
                We couldn&apos;t find anything matching <strong className="text-slate-900 font-bold">&quot;{search}&quot;</strong>. Try adjusting your search term.
              </>
            )}
          </p>
        ) : hasFilters ? (
          <p>
            {lang === 'gu'
              ? 'પસંદ કરેલા ફિલ્ટર્સ મુજબ કોઈ ઉત્પાદન ઉપલબ્ધ નથી. કૃપા કરીને અન્ય કેટેગરી પસંદ કરો.'
              : 'No products match your selected category. Try choosing another category.'}
          </p>
        ) : (
          <p>{t('checkBackLater')}</p>
        )}
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={handleClearFilters}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-sm shadow-xs hover:shadow transition-all cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          <span>{lang === 'gu' ? 'બધા ફિલ્ટર હટાવો' : 'Clear all filters'}</span>
        </button>
      )}
    </div>
  );
}

export default function NoProducts() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-200/80 py-16 px-6 text-center max-w-xl mx-auto my-6">
          <PackageSearch className="h-10 w-10 text-slate-300 animate-pulse mb-3" />
          <div className="h-4 w-32 bg-slate-100 rounded-full animate-pulse" />
        </div>
      }
    >
      <NoProductsContent />
    </Suspense>
  );
}
