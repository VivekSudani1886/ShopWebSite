'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';

interface ProductCardVariantToggleProps {
  hiddenCount: number;
  showAllVariants: boolean;
  onToggle: () => void;
  lang: 'en' | 'gu';
  hiddenSelectedQty?: number;
}

/**
 * Shared neutral dashed drawer toggle for product cards with overflowing variants
 * so it looks clearly secondary to the emerald '+ Add' cart action pills.
 */
export default function ProductCardVariantToggle({
  hiddenCount,
  showAllVariants,
  onToggle,
  lang,
  hiddenSelectedQty = 0,
}: ProductCardVariantToggleProps) {
  if (hiddenCount <= 0) return null;

  const collapsedLabel =
    lang === 'gu'
      ? `+${hiddenCount} વધુ વેરિઅન્ટ`
      : `+${hiddenCount} more ${hiddenCount === 1 ? 'variant' : 'variants'}`;

  const expandedLabel = lang === 'gu' ? 'ઓછું બતાવો' : 'Show less';

  return (
    <div className="mt-auto pt-2">
      <button
        type="button"
        aria-expanded={showAllVariants}
        onClick={onToggle}
        className={`w-full text-center text-[11px] sm:text-xs font-bold rounded-xl py-1.5 px-2.5 flex items-center justify-center flex-wrap gap-1.5 transition-all cursor-pointer leading-[1.45] outline-none focus-visible:ring-2 focus-visible:ring-blue-400 border ${
          showAllVariants
            ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
            : 'text-slate-700 hover:text-slate-900 bg-slate-100/85 hover:bg-slate-200/80 border-dashed border-slate-300'
        }`}
      >
        <span>{showAllVariants ? expandedLabel : collapsedLabel}</span>
        {showAllVariants ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-blue-600" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        )}
      </button>
    </div>
  );
}
