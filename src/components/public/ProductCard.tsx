'use client';

import { useState } from 'react';
import type { Product } from '@prisma/client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Edit, Power, PowerOff, Loader2 } from 'lucide-react';
import { toggleProductStatus, toggleVariantStatus } from '@/app/owner/products/actions';
import { useLanguage } from '@/components/LanguageProvider';
import { useCart } from '@/context/CartContext';
import {
  extractVariantDisplayParts,
  parseProductVariants,
  sliceCardVariants,
  DEFAULT_CARD_VISIBLE_VARIANTS,
} from '@/lib/variantDisplay';
import { getProductName, getVariantName, getCategoryName } from '@/lib/catalogTranslations';
import ProductCardVariantToggle from '@/components/common/ProductCardVariantToggle';
import ProductCardPriceHeader from '@/components/common/ProductCardPriceHeader';
import ProductCardVariantRow from '@/components/common/ProductCardVariantRow';
import LoadingProductImage from '@/components/common/LoadingProductImage';
import { toast } from 'sonner';

interface Variant {
  name: string;
  nameGu?: string | null;
  pieces?: string | number;
  pcs?: string | number;
  perPieceMrp?: string | number;
  mrp?: string | number;
  price: string | number;
  isActive?: boolean | null;
}

export default function ProductCard({
  product,
  isAdmin = false,
  compact = false,
  onToggleStatus,
  categoryGuMap,
  maxVisibleVariants = DEFAULT_CARD_VISIBLE_VARIANTS,
  reserveTwoLineTitle = true,
  isRowExpanded,
  onToggleRowVariants,
}: {
  product: Product & { nameGu?: string | null };
  isAdmin?: boolean;
  compact?: boolean;
  onToggleStatus?: (productId: string, currentActive: boolean) => void;
  categoryGuMap?: Record<string, string>;
  maxVisibleVariants?: number;
  reserveTwoLineTitle?: boolean;
  isRowExpanded?: boolean;
  onToggleRowVariants?: () => void;
}) {
  const { t, lang } = useLanguage();
  const router = useRouter();
  const { addItem, updateQuantity, getItemQuantity, setQuantity } = useCart();
  const [showAllVariants, setShowAllVariants] = useState(false);
  const effectiveShowAll = isRowExpanded !== undefined ? isRowExpanded : showAllVariants;
  const handleToggleVariants = onToggleRowVariants ?? (() => setShowAllVariants((prev) => !prev));
  const [isNavigatingToEdit, setIsNavigatingToEdit] = useState(false);
  const [togglingState, setTogglingState] = useState<'activating' | 'deactivating' | null>(null);
  const [localVariantStatus, setLocalVariantStatus] = useState<Record<number, boolean>>({});

  const rawVariants = parseProductVariants<Variant>(product.variants);
  const indexedRawVariants = rawVariants.map((v, idx) => ({ ...v, _rawIndex: idx }));
  const sortedRawVariants = [...indexedRawVariants].sort((a: any, b: any) => {
    const ordA = a.order !== undefined && a.order !== null && a.order !== '' ? Number(a.order) : 9999;
    const ordB = b.order !== undefined && b.order !== null && b.order !== '' ? Number(b.order) : 9999;
    return ordA - ordB;
  });
  const variants = isAdmin
    ? sortedRawVariants
    : sortedRawVariants.filter((v: any) => v.isActive !== false && v.isActive !== 'false');

  const handleToggleVariantStatus = async (rawIdx: number, currentActive: boolean, label: string) => {
    const nextActive = !currentActive;
    // Optimistically flip status immediately for zero-lag UX
    setLocalVariantStatus((prev) => ({ ...prev, [rawIdx]: nextActive }));
    toast.success(
      lang === 'gu'
        ? `${label} ${nextActive ? 'સક્રિય' : 'નિષ્ક્રિય'} થયું`
        : `${label} marked ${nextActive ? 'Active' : 'Deactive'}`
    );

    try {
      await toggleVariantStatus(product.id, rawIdx, currentActive);
    } catch {
      setLocalVariantStatus((prev) => ({ ...prev, [rawIdx]: currentActive }));
      toast.error(
        lang === 'gu'
          ? 'વેરિઅન્ટ સ્ટેટસ બદલવામાં નિષ્ફળ'
          : 'Failed to update variant status'
      );
    }
  };

  const getVariantDisplay = (rawName: string, nameGu?: string | null) =>
    getVariantName(rawName, lang, nameGu);
  const resolvedProductName = getProductName(product.name, lang, product.nameGu);
  const resolvedCategoryName = product.category
    ? getCategoryName(product.category, lang, categoryGuMap)
    : '';

  // Adapt visible variants to neighbor row height while collapsing overflowing lists behind +1 / +2 toggle
  const { displayedVariants, hiddenVariants, hiddenCount } = sliceCardVariants(
    variants,
    effectiveShowAll,
    maxVisibleVariants
  );
  const hiddenSelectedQty = !isAdmin
    ? hiddenVariants.reduce(
        (sum, hv) => sum + getItemQuantity(`${product.id}__v${hv.originalIndex}`),
        0
      )
    : 0;

  const isInactiveAdmin = !product.isActive && isAdmin;
  const showAnimatedDottedBorder = togglingState !== null;
  const dottedStrokeColor = togglingState === 'activating' ? '#10b981' : '#f59e0b';

  return (
    <div
      className={`group relative h-full flex flex-col overflow-hidden bg-white transition-all duration-300 font-sans ${
        compact ? 'rounded-xl' : 'rounded-2xl'
      } ${
        togglingState === 'activating'
          ? 'ring-2 ring-emerald-300/60 bg-emerald-50/20 shadow-sm'
          : togglingState === 'deactivating'
            ? 'ring-2 ring-amber-300/50 bg-amber-50/25 shadow-xs'
            : isInactiveAdmin
              ? 'border-2 border-dashed border-amber-500 ring-2 ring-amber-300/50 bg-amber-50/25 shadow-xs hover:border-amber-600'
              : 'border border-slate-200/90 shadow-2xs hover:shadow-md'
      }`}
    >
      {showAnimatedDottedBorder && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full z-20"
        >
          <rect
            x="1.5"
            y="1.5"
            width="calc(100% - 3px)"
            height="calc(100% - 3px)"
            rx={compact ? 11 : 15}
            fill="none"
            stroke={dottedStrokeColor}
            strokeWidth="2.5"
            strokeDasharray="6 6"
            strokeLinecap="round"
            className="animate-march-dots"
          />
        </svg>
      )}
      {/* 1. Consistent Product Image Area */}
      <div
        className={`relative w-full shrink-0 overflow-hidden flex items-center justify-center ${
          compact
            ? 'h-28 sm:h-32 md:h-32 p-1.5 rounded-t-xl'
            : 'h-32 sm:h-36 md:h-36 p-1.5 rounded-t-2xl'
        } ${
          isInactiveAdmin ? 'bg-amber-50/60' : 'bg-white'
        }`}
      >
        {isInactiveAdmin && (
          <span className="absolute top-2 left-2 z-10 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500 text-white shadow-xs">
            {lang === 'gu' ? 'નિષ્ક્રિય' : 'Inactive'}
          </span>
        )}
        <LoadingProductImage
          src={product.imageUrl}
          alt={product.name}
          optimizeCloudinary
          emptyLabel={t('noImage')}
          imgClassName="h-full w-full object-contain group-hover:scale-105"
        />
      </div>

      {/* 2. Product Details Body */}
      <div className={`flex flex-1 flex-col ${compact ? 'p-2 pt-1' : 'p-2.5 sm:p-3 pt-1.5'}`}>
        {/* Category & Variant Count Badges */}
        <div className={`flex items-start justify-between gap-1 mb-1 flex-wrap ${compact ? 'min-h-[24px]' : 'min-h-[28px] sm:min-h-[32px]'}`}>
          {product.category ? (
            <span className="text-[10px] sm:text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded uppercase tracking-tight leading-[1.35] whitespace-normal">
              {resolvedCategoryName}
            </span>
          ) : (
            <span />
          )}

          {(variants.length > 1 || isAdmin) && (
            <div className="flex items-center gap-1 flex-wrap shrink-0 justify-end">
              {variants.length > 1 && (
                <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0 leading-[1.35] whitespace-nowrap">
                  {variants.length} {lang === 'gu' ? 'વેરિઅન્ટ' : 'Variants'}
                </span>
              )}
              {isAdmin && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 leading-[1.35] ${
                    product.isActive
                      ? 'bg-green-100 text-green-800'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {product.isActive
                    ? lang === 'gu'
                      ? 'સક્રિય'
                      : 'Active'
                    : lang === 'gu'
                    ? 'નિષ્ક્રિય'
                    : 'Inactive'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Product Name (Row-synchronized slot avoids blank gap on 1-line rows and aligns 2-line neighbors) */}
        <h3 
          className={`${
            compact
              ? 'text-xs sm:text-sm font-bold text-slate-950 leading-[1.35]'
              : 'text-xs sm:text-base md:text-lg font-black text-slate-950 leading-[1.3] sm:leading-[1.4]'
          } flex items-start break-words ${
            reserveTwoLineTitle
              ? compact
                ? 'min-h-[34px] sm:min-h-[38px]'
                : 'min-h-[34px] sm:min-h-[48px] md:min-h-[52px]'
              : 'min-h-[18px] sm:min-h-[24px]'
          }`}
          title={product.name}
        >
          {resolvedProductName}
        </h3>

        {/* 3. Available Pack/Variant Rows (Show Pack | Wholesale Rate column header only on Owner cards where Price is flush right) */}
        {variants && variants.length > 0 ? (
          <div className={`mt-1.5 pt-1.5 border-t border-slate-100 flex flex-1 flex-col ${isAdmin ? 'pb-2' : ''}`}>
            {isAdmin && <ProductCardPriceHeader lang={lang} />}

            <div className="divide-y divide-slate-100">
              {displayedVariants.map((v) => {
                const pcsValue = v.pieces || v.pcs;
                const mrpValue = v.perPieceMrp || v.mrp;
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

                const rawIdx = (v as any)._rawIndex ?? v.originalIndex;
                const serverActive = v.isActive !== false && (v as any).isActive !== 'false';
                const currentActive =
                  rawIdx in localVariantStatus ? localVariantStatus[rawIdx] : serverActive;
                const statusBadge: 'active' | 'deactive' | null = isAdmin
                  ? (currentActive ? 'active' : 'deactive')
                  : null;

                const variantKey = `${product.id}__v${v.originalIndex}`;
                const qty = getItemQuantity(variantKey);
                const productName = resolvedProductName;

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
                    onToggleStatus={
                      isAdmin
                        ? () => handleToggleVariantStatus(rawIdx, currentActive, packLabel)
                        : undefined
                    }
                    mrpFormatted={mrpFormatted}
                    price={isPriceNa ? 'N/A' : v.price}
                    lang={lang}
                    showCartControl={!isAdmin}
                    qty={qty}
                    onAdd={() =>
                      addItem({
                        id: variantKey,
                        productId: product.id,
                        rawProductName: product.name,
                        productName,
                        productNameGu: product.nameGu ?? null,
                        rawVariantName: v.name,
                        variantName: fullVariantLabel,
                        variantNameGu: v.nameGu ?? null,
                        variantIndex: v.originalIndex,
                        pcs: pcsValue,
                        mrp: mrpFormatted || undefined,
                        price: isPriceNa ? 0 : Number(v.price),
                        imageUrl: product.imageUrl,
                        category: product.category,
                      })
                    }
                    onIncrement={() => updateQuantity(variantKey, 1)}
                    onDecrement={() => updateQuantity(variantKey, -1)}
                    onSetQty={(newQty) => setQuantity(variantKey, newQty)}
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
          <div className={`mt-1.5 pt-1.5 border-t border-slate-100 flex flex-1 flex-col ${isAdmin ? 'pb-2' : ''}`}>
            {isAdmin && <ProductCardPriceHeader lang={lang} />}
            {(() => {
              const singleKey = `${product.id}__single`;
              const singleQty = getItemQuantity(singleKey);
              const productName = resolvedProductName;

              return (
                <ProductCardVariantRow
                  packLabel={lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack'}
                  price={product.price.toString()}
                  lang={lang}
                  showCartControl={!isAdmin}
                  qty={singleQty}
                  onAdd={() =>
                    addItem({
                      id: singleKey,
                      productId: product.id,
                      rawProductName: product.name,
                      productName,
                      productNameGu: product.nameGu ?? null,
                      rawVariantName: '',
                      variantName: lang === 'gu' ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack',
                      variantIndex: -1,
                      price: Number(product.price),
                      imageUrl: product.imageUrl,
                      category: product.category,
                    })
                  }
                  onIncrement={() => updateQuantity(singleKey, 1)}
                  onDecrement={() => updateQuantity(singleKey, -1)}
                  onSetQty={(newQty) => setQuantity(singleKey, newQty)}
                />
              );
            })()}
          </div>
        ) : (
          <div className="mt-1.5 pt-2 border-t border-slate-100 flex-1 flex flex-col items-center justify-center my-1">
            <div className="w-full flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 bg-slate-50/70 px-3 py-4 text-center gap-1.5">
              {product.description?.trim() ? (
                <p className="text-[11px] sm:text-xs text-slate-600 line-clamp-3 leading-relaxed">
                  {product.description}
                </p>
              ) : (
                <p className="text-[11px] font-semibold text-slate-400">
                  {lang === 'gu' ? 'વેરિઅન્ટ / ભાવ ઉમેરેલ નથી' : 'No variants or price added'}
                </p>
              )}
              {isAdmin && (
                <Link
                  href={`/owner/products/${product.id}/edit`}
                  onClick={() => setIsNavigatingToEdit(true)}
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 px-2.5 py-1 rounded-lg transition-colors"
                >
                  <Edit className="w-3 h-3" />
                  <span>{lang === 'gu' ? 'ભાવ / વેરિઅન્ટ ઉમેરો' : 'Add Variants & Price'}</span>
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Admin Quick Action Controls pinned to bottom for uniform row height */}
        {isAdmin && (
          <div className="mt-auto pt-2.5 border-t border-slate-100 flex gap-1.5">
            <button
              type="button"
              disabled={togglingState !== null}
              onClick={async (e) => {
                e.preventDefault();
                if (togglingState !== null) return;
                const nextStatus = !product.isActive;
                setTogglingState(nextStatus ? 'activating' : 'deactivating');
                try {
                  onToggleStatus?.(product.id, product.isActive);
                  toast.success(nextStatus ? `"${product.name}" activated` : `"${product.name}" deactivated`);
                  await Promise.all([
                    toggleProductStatus(product.id, product.isActive),
                    new Promise((resolve) => setTimeout(resolve, 800)),
                  ]);
                } finally {
                  setTogglingState(null);
                }
              }}
              className={`flex-1 rounded-lg py-1.5 px-2 text-[10px] font-extrabold transition-all cursor-pointer disabled:opacity-70 inline-flex items-center justify-center gap-1.5 shadow-2xs ${
                product.isActive
                  ? 'border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300'
                  : 'border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
              }`}
            >
              {togglingState !== null ? (
                <>
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                  <span>
                    {togglingState === 'activating'
                      ? (lang === 'gu' ? 'સક્રિય થાય છે...' : 'Activating...')
                      : (lang === 'gu' ? 'નિષ્ક્રિય થાય છે...' : 'Deactivating...')}
                  </span>
                </>
              ) : product.isActive ? (
                <>
                  <PowerOff className="h-3 w-3 shrink-0 text-rose-600" />
                  <span>{lang === 'gu' ? 'નિષ્ક્રિય કરો' : 'Deactivate'}</span>
                </>
              ) : (
                <>
                  <Power className="h-3 w-3 shrink-0 text-white" />
                  <span>{lang === 'gu' ? 'ફરી સક્રિય કરો' : 'Reactivate'}</span>
                </>
              )}
            </button>
            <Link
              href={`/owner/products/${product.id}/edit`}
              prefetch={true}
              onClick={() => {
                setIsNavigatingToEdit(true);
              }}
              className={`flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 px-2.5 py-1.5 hover:bg-slate-50 transition-colors cursor-pointer ${isNavigatingToEdit ? 'pointer-events-none opacity-70' : ''}`}
              title={lang === 'gu' ? 'પ્રોડક્ટમાં ફેરફાર કરો' : 'Edit Product'}
            >
              {isNavigatingToEdit ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              ) : (
                <Edit className="h-3.5 w-3.5 text-slate-700" />
              )}
            </Link>
          </div>
        )}
      </div>

      {/* Small Loading Modal when opening product edit */}
      {isNavigatingToEdit && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/30 backdrop-blur-[1px] animate-in fade-in duration-150">
          <div className="w-56 bg-white/95 rounded-2xl shadow-2xl border border-slate-200/80 p-4 flex flex-col items-center justify-center gap-2.5 animate-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            </div>
            <div className="text-center px-1">
              <p className="text-xs font-bold text-slate-500">
                {lang === 'gu' ? 'લોડ થઈ રહ્યું છે' : 'Loading'}
              </p>
              <p className="text-xs font-black text-slate-900 mt-0.5 truncate max-w-[200px]" title={resolvedProductName}>
                {resolvedProductName}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium">
                {lang === 'gu' ? 'કૃપા કરીને થોડીવાર રાહ જુઓ...' : 'Please wait a moment...'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
