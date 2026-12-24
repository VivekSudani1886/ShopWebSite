'use client';

import { Check, Loader2, X } from 'lucide-react';
import ProductCardCartControl from '@/components/common/ProductCardCartControl';
import { toEnglishDigits } from '@/lib/variantDisplay';

interface ProductCardVariantRowProps {
  packLabel: string;
  pcsTag?: string;
  mrpFormatted?: string;
  price?: string | number | null;
  lang: 'en' | 'gu';
  showCartControl?: boolean;
  qty?: number;
  statusBadge?: 'active' | 'deactive' | null;
  onToggleStatus?: () => void;
  isTogglingStatus?: boolean;
  onAdd?: () => void;
  onIncrement?: () => void;
  onDecrement?: () => void;
  onSetQty?: (qty: number) => void;
}

/**
 * Shared compact Pack / MRP / Wholesale Price / '+ Add' row rendered on product cards.
 * Keeps no-MRP rows on a tight single line and pairs concise MRP badges side-by-side with '+ Add'.
 */
export default function ProductCardVariantRow({
  packLabel,
  pcsTag,
  mrpFormatted,
  price,
  lang,
  showCartControl = false,
  qty = 0,
  statusBadge = null,
  onToggleStatus,
  isTogglingStatus = false,
  onAdd,
  onIncrement,
  onDecrement,
  onSetQty,
}: ProductCardVariantRowProps) {
  const rawPriceStr = price !== null && price !== undefined ? String(price).trim() : '';
  const isPriceNa =
    rawPriceStr === '' || rawPriceStr.toUpperCase() === 'N/A';
  const formattedPrice = isPriceNa ? 'N/A' : `₹${toEnglishDigits(rawPriceStr)}`;
  const priceNode = isPriceNa ? (
    <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10.5px] sm:text-xs font-extrabold leading-tight">
      N/A
    </span>
  ) : (
    <span className="shrink-0 text-xs sm:text-base md:text-lg font-black text-blue-700 tabular-nums leading-snug pt-0.5">
      {formattedPrice}
    </span>
  );
  const compactMrpLabel = mrpFormatted
    ? lang === 'gu'
      ? `MRP: ${toEnglishDigits(mrpFormatted)}/નંગ`
      : `MRP: ${toEnglishDigits(mrpFormatted)}/pc`
    : '';

  const statusLabel =
    statusBadge === 'active'
      ? lang === 'gu'
        ? 'સક્રિય'
        : 'Active'
      : lang === 'gu'
        ? 'નિષ્ક્રિય'
        : 'Deactive';

  const statusBadgeElement = statusBadge ? (
    onToggleStatus ? (
      <button
        type="button"
        onClick={onToggleStatus}
        disabled={isTogglingStatus}
        title={
          statusBadge === 'active'
            ? lang === 'gu'
              ? 'આ વેરિઅન્ટ નિષ્ક્રિય કરવા ક્લિક કરો'
              : 'Click to deactivate this variant'
            : lang === 'gu'
              ? 'આ વેરિઅન્ટ સક્રિય કરવા ક્લિક કરો'
              : 'Click to activate this variant'
        }
        aria-label={statusLabel}
        className={`inline-flex items-center justify-center w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full border shrink-0 shadow-2xs transition-all cursor-pointer active:scale-95 disabled:opacity-60 ${
          statusBadge === 'active'
            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border-emerald-300'
            : 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-300'
        }`}
      >
        {isTogglingStatus ? (
          <Loader2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 animate-spin" />
        ) : statusBadge === 'active' ? (
          <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
        ) : (
          <X className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
        )}
      </button>
    ) : (
      <span
        className={`inline-flex items-center justify-center w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-full border shrink-0 shadow-2xs ${
          statusBadge === 'active'
            ? 'bg-emerald-50 text-emerald-600 border-emerald-300'
            : 'bg-rose-50 text-rose-600 border-rose-300'
        }`}
        title={statusLabel}
        aria-label={statusBadge === 'active' ? 'Active' : 'Inactive'}
      >
        {statusBadge === 'active' ? (
          <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
        ) : (
          <X className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
        )}
      </span>
    )
  ) : null;

  const cartControl =
    showCartControl && onAdd && onIncrement && onDecrement ? (
      <ProductCardCartControl
        qty={qty}
        lang={lang}
        onAdd={onAdd}
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        onSetQty={onSetQty}
      />
    ) : null;

  // When cartControl is present (Public Customer Store & Owner POS Billing):
  // Line 1: Variant name & PCS badges on left, Wholesale Price on the RIGHT SIDE.
  // Line 2: MRP badge (if available) on left, Stepper / + Add button on right.
  // Full responsive typography: compact on mobile, large and prominent on web!
  if (showCartControl) {
    return (
      <div className="py-1 sm:py-1.5 first:pt-0.5 last:pb-0.5 space-y-0.5 sm:space-y-1">
        {/* Line 1: Variant Name & Badges (Left) | Wholesale Price (Right) */}
        <div className="flex items-start justify-between gap-1.5 min-w-0">
          <div className="min-w-0 flex-1 flex items-center gap-1 sm:gap-1.5 flex-wrap">
            <span className="text-[11.5px] sm:text-sm md:text-base font-bold text-slate-800 leading-snug break-words">
              {packLabel}
            </span>
            {pcsTag && (
              <span className="inline-flex items-center px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/90 text-[9px] sm:text-xs font-extrabold leading-tight whitespace-nowrap">
                {pcsTag}
              </span>
            )}
            {statusBadgeElement}
          </div>

          {priceNode}
        </div>

        {/* Line 2: MRP Badge (Left, if present) | Stepper / + Add (Right) */}
        <div className="flex items-center justify-between gap-1 sm:gap-2 pt-0.5 min-w-0">
          {compactMrpLabel ? (
            <span className="inline-flex items-center text-[10.5px] sm:text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded-md sm:rounded leading-tight whitespace-nowrap shrink-0 max-w-[60%] sm:max-w-[55%] truncate">
              {compactMrpLabel}
            </span>
          ) : (
            <div />
          )}

          {cartControl && <div className="ml-auto shrink-0">{cartControl}</div>}
        </div>
      </div>
    );
  }

  // When showCartControl is false (e.g. Admin Inventory View):
  if (compactMrpLabel) {
    return (
      <div className="py-1 sm:py-1.5 first:pt-0.5 last:pb-0.5 space-y-0.5 sm:space-y-1">
        <div className="flex items-start justify-between gap-1.5 min-w-0">
          <div className="min-w-0 flex-1 flex items-center gap-1 sm:gap-1.5 flex-wrap">
            <span className="text-[11.5px] sm:text-sm md:text-base font-bold text-slate-800 leading-snug break-words">
              {packLabel}
            </span>
            {pcsTag && (
              <span className="inline-flex items-center px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/90 text-[9px] sm:text-xs font-extrabold leading-tight whitespace-nowrap">
                {pcsTag}
              </span>
            )}
            {statusBadgeElement}
          </div>

          {priceNode}
        </div>

        <div className="flex items-center gap-1.5 min-h-[20px]">
          <span className="inline-flex items-center text-[10.5px] sm:text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded-md sm:rounded leading-tight whitespace-nowrap shrink-0">
            {compactMrpLabel}
          </span>
        </div>
      </div>
    );
  }

  // Compact 1-line layout for read-only rows with NO MRP and NO cart control
  return (
    <div className="py-1 sm:py-1.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-1.5 min-w-0">
      <div className="min-w-0 flex-1 flex items-center gap-1 sm:gap-1.5 flex-wrap">
        <span className="text-[11.5px] sm:text-sm md:text-base font-bold text-slate-800 leading-snug break-words">
          {packLabel}
        </span>
        {pcsTag && (
          <span className="inline-flex items-center px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/90 text-[9px] sm:text-xs font-extrabold leading-tight whitespace-nowrap">
            {pcsTag}
          </span>
        )}
        {statusBadgeElement}
      </div>

      {priceNode}
    </div>
  );
}

