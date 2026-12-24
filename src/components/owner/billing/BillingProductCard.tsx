'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { BillingProductOption } from '@/lib/billingActions';
import {
  extractVariantDisplayParts,
  sliceCardVariants,
  DEFAULT_CARD_VISIBLE_VARIANTS,
} from '@/lib/variantDisplay';
import { getProductName, getVariantName, getCategoryName } from '@/lib/catalogTranslations';
import ProductCardVariantToggle from '@/components/common/ProductCardVariantToggle';
import ProductCardVariantRow from '@/components/common/ProductCardVariantRow';
import LoadingProductImage from '@/components/common/LoadingProductImage';

interface BillingProductCardProps {
  product: BillingProductOption;
  categoryGuMap?: Record<string, string>;
  maxVisibleVariants?: number;
  reserveTwoLineTitle?: boolean;
  getItemQuantity: (key: string) => number;
  onAddItem: (item: {
    key: string;
    productId: string;
    productName: string;
    productNameGu?: string | null;
    rawProductName?: string;
    variantName: string;
    variantNameGu?: string | null;
    rawVariantName?: string;
    pcs?: string | number | null;
    mrp?: string | number | null;
    unitPrice: number;
  }) => void;
  onUpdateQuantity: (key: string, delta: number) => void;
  onSetQuantity?: (key: string, qty: number) => void;
  onAddCustomVariant?: (product: BillingProductOption) => void;
  isRowExpanded?: boolean;
  onToggleRowVariants?: () => void;
}

export default function BillingProductCard({
  product,
  categoryGuMap,
  maxVisibleVariants = DEFAULT_CARD_VISIBLE_VARIANTS,
  reserveTwoLineTitle = true,
  getItemQuantity,
  onAddItem,
  onUpdateQuantity,
  onSetQuantity,
  onAddCustomVariant,
  isRowExpanded,
  onToggleRowVariants,
}: BillingProductCardProps) {
  const { lang } = useLanguage();
  const [showAllVariants, setShowAllVariants] = useState(false);
  const effectiveShowAll = isRowExpanded !== undefined ? isRowExpanded : showAllVariants;
  const handleToggleVariants = onToggleRowVariants ?? (() => setShowAllVariants((prev) => !prev));

  const rawVariants = product.variants || [];
  const variants = [...rawVariants].sort((a: any, b: any) => {
    const ordA = a.order !== undefined && a.order !== null && a.order !== '' ? Number(a.order) : 9999;
    const ordB = b.order !== undefined && b.order !== null && b.order !== '' ? Number(b.order) : 9999;
    return ordA - ordB;
  });

  const getVariantDisplay = (rawName: string, nameGu?: string | null) =>
    getVariantName(rawName, lang, nameGu);

  // Adapt visible variants to neighbor row height while collapsing overflowing lists behind +1 / +2 toggle
  const { displayedVariants, hiddenVariants, hiddenCount } = sliceCardVariants(
    variants,
    effectiveShowAll,
    maxVisibleVariants
  );
  const hiddenSelectedQty = hiddenVariants.reduce(
    (sum, hv) => sum + getItemQuantity(`${product.id}__v${hv.originalIndex}`),
    0
  );

  const translatedProductName = getProductName(product.name, lang, product.nameGu);
  const translatedCategoryName = product.category
    ? getCategoryName(product.category, lang, categoryGuMap)
    : '';

  return (
    <div
      className={`group h-full flex flex-col overflow-hidden rounded-2xl bg-white transition-all duration-200 font-sans ${
        !product.isActive
          ? 'border-2 border-dashed border-amber-500 ring-2 ring-amber-300/50 bg-amber-50/25 shadow-xs hover:border-amber-600'
          : 'border border-slate-200/90 shadow-2xs hover:shadow-md'
      }`}
    >
      {/* 1. Product Image Area */}
      <div
        className={`relative w-full h-36 sm:h-36 lg:h-32 xl:h-36 shrink-0 overflow-hidden flex items-center justify-center p-1 sm:p-1.5 rounded-t-2xl ${
          !product.isActive ? 'bg-amber-50/60' : 'bg-white'
        }`}
      >
        {!product.isActive && (
          <span className="absolute top-2 left-2 z-10 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500 text-white shadow-xs">
            {lang === 'gu' ? 'નિષ્ક્રિય' : 'Inactive'}
          </span>
        )}
        <LoadingProductImage
          src={product.imageUrl}
          alt={product.name}
          optimizeCloudinary
          emptyLabel={lang === 'gu' ? 'ઇમેજ નથી' : 'No image'}
          imgClassName="h-full w-full object-contain group-hover:scale-105"
        />
      </div>

      {/* 2. Product Details Body */}
      <div className="flex flex-1 flex-col p-2.5 lg:p-2.5 pt-1.5">
        {/* Category & Variant Count Badges */}
        <div className="flex items-start justify-between gap-1 mb-1 flex-wrap min-h-[26px]">
          {product.category ? (
            <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded uppercase tracking-tight leading-[1.35] whitespace-normal">
              {translatedCategoryName}
            </span>
          ) : (
            <span />
          )}

          {variants.length > 1 && (
            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0 leading-[1.35] whitespace-nowrap">
              {variants.length} {lang === 'gu' ? 'વેરિઅન્ટ' : 'Variants'}
            </span>
          )}
        </div>

        {/* Product Name */}
        <h3
          className={`text-xs sm:text-sm font-black text-slate-950 leading-[1.3] flex items-start break-words ${
            reserveTwoLineTitle ? 'min-h-[34px] sm:min-h-[38px]' : 'min-h-[18px] sm:min-h-[20px]'
          }`}
          title={product.name}
        >
          {translatedProductName}
        </h3>

        {/* 3. Available Pack/Variant Rows */}
        {variants && variants.length > 0 ? (
          <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex flex-1 flex-col">
            <div className="divide-y divide-slate-100">
              {displayedVariants.map((v) => {
                const pcsValue = v.pieces || v.pcs;
                const mrpValue = v.mrp;
                let mrpFormatted = '';
                if (mrpValue) {
                  const s = String(mrpValue).trim().replace(/^mrp[:\s]*/i, '');
                  mrpFormatted = s.startsWith('₹') ? s : `₹${s}`;
                }

                const variantDisplayName = getVariantDisplay(v.name, v.nameGu);
                const { packLabel, pcsTag, fullVariantLabel } = extractVariantDisplayParts(
                  variantDisplayName,
                  pcsValue,
                  lang
                );

                const isInactive = v.isActive === false || (v as any).isActive === 'false';
                const statusBadge: 'active' | 'deactive' = isInactive ? 'deactive' : 'active';

                const variantKey = `${product.id}__v${v.originalIndex}`;
                const qty = getItemQuantity(variantKey);

                const isPriceNa =
                  Boolean((v as any).priceNotAvailable) ||
                  v.price === null ||
                  v.price === undefined ||
                  String(v.price).trim() === '' ||
                  String(v.price).trim().toUpperCase() === 'N/A';

                return (
                  <ProductCardVariantRow
                    key={v.originalIndex}
                    packLabel={packLabel}
                    pcsTag={pcsTag}
                    statusBadge={statusBadge}
                    mrpFormatted={mrpFormatted}
                    price={isPriceNa ? 'N/A' : v.price}
                    lang={lang}
                    showCartControl={true}
                    qty={qty}
                    onAdd={() =>
                      onAddItem({
                        key: variantKey,
                        productId: product.id,
                        productName: product.name,
                        productNameGu: product.nameGu ?? null,
                        rawProductName: product.name,
                        variantName: fullVariantLabel,
                        variantNameGu: v.nameGu ?? null,
                        rawVariantName: v.name,
                        pcs: pcsValue,
                        mrp: mrpValue,
                        unitPrice: isPriceNa ? 0 : Number(v.price),
                      })
                    }
                    onIncrement={() => onUpdateQuantity(variantKey, 1)}
                    onDecrement={() => onUpdateQuantity(variantKey, -1)}
                    onSetQty={(newQty) =>
                      onSetQuantity
                        ? onSetQuantity(variantKey, newQty)
                        : onUpdateQuantity(variantKey, newQty - qty)
                    }
                  />
                );
              })}
            </div>

            <ProductCardVariantToggle
              hiddenCount={hiddenCount}
              showAllVariants={effectiveShowAll}
              onToggle={handleToggleVariants}
              lang={lang}
              hiddenSelectedQty={hiddenSelectedQty}
            />
          </div>
        ) : product.price != null ? (
          /* Fallback Single Wholesale Price in matching row format */
          <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex flex-1 flex-col">
            {(() => {
              const singleKey = `${product.id}__single`;
              const singleQty = getItemQuantity(singleKey);

              return (
                <ProductCardVariantRow
                  packLabel={lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack'}
                  price={product.price.toString()}
                  lang={lang}
                  showCartControl={true}
                  qty={singleQty}
                  onAdd={() =>
                    onAddItem({
                      key: singleKey,
                      productId: product.id,
                      productName: product.name,
                      productNameGu: product.nameGu ?? null,
                      rawProductName: product.name,
                      variantName: lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack',
                      rawVariantName: 'Standard Pack',
                      unitPrice: Number(product.price),
                    })
                  }
                  onIncrement={() => onUpdateQuantity(singleKey, 1)}
                  onDecrement={() => onUpdateQuantity(singleKey, -1)}
                  onSetQty={(newQty) =>
                    onSetQuantity
                      ? onSetQuantity(singleKey, newQty)
                      : onUpdateQuantity(singleKey, newQty - singleQty)
                  }
                />
              );
            })()}
          </div>
        ) : (
          <div className="mt-1.5 pt-2 border-t border-slate-100 flex-1 flex flex-col items-center justify-center my-1">
            <div className="w-full flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 bg-slate-50/70 px-3 py-4 text-center gap-2">
              <p className="text-[11px] font-semibold text-slate-400">
                {lang === 'gu' ? 'કોઈ વેરિઅન્ટ ઉમેરેલ નથી' : 'No variants added'}
              </p>
              {onAddCustomVariant && (
                <button
                  type="button"
                  onClick={() => onAddCustomVariant(product)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>{lang === 'gu' ? 'વેરિઅન્ટ ઉમેરો' : 'Add Variant to Bill'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

