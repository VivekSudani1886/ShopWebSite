'use client';

interface ProductCardPriceHeaderProps {
  lang: 'en' | 'gu';
}

/**
 * Compact column label row separating Pack details (left) from Wholesale Rate (right)
 * with natural letter spacing and tight vertical rhythm right below the card divider.
 */
export default function ProductCardPriceHeader({ lang }: ProductCardPriceHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] font-semibold tracking-normal text-slate-500 pb-1 leading-[1.45]">
      <span className="text-left min-w-0 truncate">
        {lang === 'gu' ? 'પેક' : 'Pack'}
      </span>
      <span className="text-right whitespace-nowrap shrink-0">
        {lang === 'gu' ? 'ભાવ' : 'Price'}
      </span>
    </div>
  );
}
