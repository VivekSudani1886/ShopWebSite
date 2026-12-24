'use client';

import { Plus } from 'lucide-react';
import QuantityStepperInput from './QuantityStepperInput';

interface ProductCardCartControlProps {
  qty: number;
  lang: 'en' | 'gu';
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onSetQty?: (qty: number) => void;
}

/**
 * Compact Blinkit-style emerald '+ Add' / '- qty +' pill rendered per variant row.
 * Uses shared QuantityStepperInput with emerald theme for consistent behavior,
 * high-contrast editable white input box, backspace clearing, and min 0.5 validation.
 */
export default function ProductCardCartControl({
  qty,
  lang,
  onAdd,
  onIncrement,
  onDecrement,
  onSetQty,
}: ProductCardCartControlProps) {
  if (qty <= 0) {
    return (
      <button
        type="button"
        onClick={onAdd}
        className="h-6 sm:h-7 md:h-7.5 min-w-[44px] sm:min-w-[60px] md:min-w-[66px] px-2 sm:px-3 rounded-md sm:rounded-lg border border-orange-500 bg-orange-50/95 hover:bg-orange-600 hover:border-orange-600 text-orange-700 hover:text-white text-[10px] sm:text-xs md:text-sm font-black leading-none inline-flex items-center justify-center gap-0.5 sm:gap-1 transition-all active:scale-95 cursor-pointer shadow-2xs shrink-0"
      >
        <Plus className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 stroke-[2.75] shrink-0" />
        <span>{lang === 'gu' ? 'ઉમેરો' : 'Add'}</span>
      </button>
    );
  }

  return (
    <QuantityStepperInput
      quantity={qty}
      onUpdateQuantity={(delta) => (delta > 0 ? onIncrement() : onDecrement())}
      onSetQuantity={onSetQty}
      lang={lang}
      theme="orange"
    />
  );
}
