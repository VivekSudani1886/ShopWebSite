'use client';

import { useState } from 'react';
import { Power, Eye, EyeOff, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { toggleCategoryProductsStatus } from '@/app/owner/categories/actions';
import { useLanguage } from '@/components/LanguageProvider';
import { getCategoryName } from '@/lib/catalogTranslations';

interface CategoryActionBannerProps {
  categoryName?: string;
  categoryGuMap?: Record<string, string>;
  totalProducts: number;
  activeProducts: number;
  onStatusToggle?: (newActive: boolean) => void;
}

export default function CategoryActionBanner({
  categoryName,
  categoryGuMap,
  totalProducts,
  activeProducts,
  onStatusToggle,
}: CategoryActionBannerProps) {
  const [isPending, setIsPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { lang } = useLanguage();

  if (!categoryName || totalProducts === 0) return null;

  const translatedName = getCategoryName(categoryName, lang, categoryGuMap);
  const isAllInactive = activeProducts === 0;

  const handleToggle = async () => {
    setIsPending(true);
    setNotice(null);
    const newActiveState = isAllInactive;
    onStatusToggle?.(newActiveState);
    try {
      const res = await toggleCategoryProductsStatus(categoryName, newActiveState);
      setNotice(
        newActiveState
          ? `Activated all products in ${translatedName}`
          : `Deactivated all products in ${translatedName}`
      );
      setTimeout(() => setNotice(null), 3500);
    } catch (err: any) {
      onStatusToggle?.(!newActiveState); // Revert on failure
      toast.error(err?.message || 'Failed to update category status');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className={`rounded-xl border p-4 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
      isAllInactive
        ? 'bg-red-50/80 border-red-200 text-red-900'
        : 'bg-blue-50/80 border-blue-200 text-blue-900'
    }`}>
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg shrink-0 ${isAllInactive ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
          <Power className="h-5 w-5" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-bold text-sm sm:text-base">
              Category: <span className="underline decoration-2">{translatedName}</span>
            </h4>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
              isAllInactive
                ? 'bg-red-200/80 text-red-800'
                : 'bg-green-100 text-green-800 border border-green-200'
            }`}>
              {isAllInactive ? 'All Deactivated' : `${activeProducts} of ${totalProducts} Active`}
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            {isAllInactive
              ? 'None of the products in this category are visible to customers.'
              : 'Products in this category are visible in customer catalog.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        {notice && (
          <span className="text-xs font-semibold text-green-700 flex items-center gap-1">
            <Check className="h-3.5 w-3.5" /> {notice}
          </span>
        )}

        <button
          type="button"
          onClick={handleToggle}
          disabled={isPending}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all shadow-xs active:scale-95 cursor-pointer ${
            isAllInactive
              ? 'bg-green-600 hover:bg-green-700 text-white'
              : 'bg-amber-600 hover:bg-amber-700 text-white'
          }`}
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Updating...</span>
            </>
          ) : isAllInactive ? (
            <>
              <Eye className="h-4 w-4" />
              <span>Activate All in {translatedName}</span>
            </>
          ) : (
            <>
              <EyeOff className="h-4 w-4" />
              <span>Deactivate All in {translatedName}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
