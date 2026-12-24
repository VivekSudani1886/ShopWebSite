'use client';

import { useState } from 'react';
import { Plus, Trash2, Sparkles, Loader2, ArrowUp, ChevronUp, ChevronDown, ArrowUpDown, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { autoTranslateToGujarati, autoTranslateToEnglish } from '@/lib/translateActions';
import { getVariantName } from '@/lib/catalogTranslations';

function preventSelectAllOnFocus(e: React.FocusEvent<HTMLInputElement>) {
  const input = e.currentTarget;
  requestAnimationFrame(() => {
    if (
      document.activeElement === input &&
      input.value.length > 0 &&
      input.selectionStart === 0 &&
      input.selectionEnd === input.value.length
    ) {
      const endPos = input.value.length;
      input.setSelectionRange(endPos, endPos);
    }
  });
}

export interface ProductVariantFormRow {
  name: string;
  nameGu: string;
  pieces: string;
  perPieceMrp: string;
  price: string;
  priceNotAvailable?: boolean;
  isActive: boolean;
  order: string | number;
}

interface ProductVariantsFieldsProps {
  initialVariants?: Array<{
    name?: string | null;
    nameGu?: string | null;
    pieces?: string | number | null;
    pcs?: string | number | null;
    perPieceMrp?: string | number | null;
    mrp?: string | number | null;
    price?: string | number | null;
    priceNotAvailable?: boolean | null;
    isActive?: boolean | null;
    order?: string | number | null;
  }>;
  variantNameErrors?: number[];
  onClearVariantNameError?: (index: number) => void;
}

function getInitialVariantRows(
  initialVariants: ProductVariantsFieldsProps['initialVariants']
): ProductVariantFormRow[] {
  if (!Array.isArray(initialVariants) || initialVariants.length === 0) return [];

  const rows = initialVariants.map((v, idx) => {
    const rawName = (v.name || '').toString();
    const savedGu = (v.nameGu || '').toString().trim();
    const resolvedGu = savedGu || (rawName ? getVariantName(rawName, 'gu') : '');
    const initialGu = savedGu || (resolvedGu && resolvedGu !== rawName ? resolvedGu : '');

    const rawPriceStr = v.price !== undefined && v.price !== null ? String(v.price).trim() : '';
    const isNaPrice =
      Boolean(v.priceNotAvailable) ||
      rawPriceStr === '' ||
      rawPriceStr.toUpperCase() === 'N/A';

    return {
      name: rawName,
      nameGu: initialGu,
      pieces: (v.pieces ?? v.pcs ?? '').toString(),
      perPieceMrp: (v.perPieceMrp ?? v.mrp ?? '').toString(),
      price: isNaPrice ? '' : rawPriceStr,
      priceNotAvailable: isNaPrice,
      isActive: v.isActive !== false && (v as any).isActive !== 'false',
      order: (v as any).order !== undefined && (v as any).order !== null && (v as any).order !== ''
        ? Number((v as any).order)
        : idx + 1,
    };
  });

  return rows.sort((a, b) => Number(a.order) - Number(b.order));
}

export default function ProductVariantsFields({
  initialVariants = [],
  variantNameErrors = [],
  onClearVariantNameError,
}: ProductVariantsFieldsProps) {
  const [variants, setVariants] = useState<ProductVariantFormRow[]>(() =>
    getInitialVariantRows(initialVariants)
  );
  const [translatingIndex, setTranslatingIndex] = useState<number | null>(null);
  const [translatingEnIndex, setTranslatingEnIndex] = useState<number | null>(null);
  const [isTranslatingAll, setIsTranslatingAll] = useState(false);

  const addVariant = () =>
    setVariants((prev) => [
      ...prev,
      {
        name: '',
        nameGu: '',
        pieces: '',
        perPieceMrp: '',
        price: '',
        priceNotAvailable: false,
        isActive: true,
        order: prev.length + 1,
      },
    ]);

  const removeVariant = (index: number) =>
    setVariants((prev) =>
      prev.filter((_, i) => i !== index).map((v, i) => ({ ...v, order: i + 1 }))
    );

  const updateVariant = <K extends keyof ProductVariantFormRow>(
    index: number,
    field: K,
    value: ProductVariantFormRow[K]
  ) => {
    setVariants((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const moveVariantToTop = (index: number) => {
    if (index <= 0) return;
    setVariants((prev) => {
      const target = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      const reordered = [target, ...rest];
      return reordered.map((item, i) => ({ ...item, order: i + 1 }));
    });
    toast.success('Variant moved to Top!');
  };

  const moveVariantUp = (index: number) => {
    if (index <= 0) return;
    setVariants((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next.map((item, i) => ({ ...item, order: i + 1 }));
    });
  };

  const moveVariantDown = (index: number) => {
    setVariants((prev) => {
      if (index >= prev.length - 1) return prev;
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next.map((item, i) => ({ ...item, order: i + 1 }));
    });
  };

  const sortByOrder = () => {
    setVariants((prev) => {
      const next = [...prev].sort((a, b) => {
        const ordA = a.order !== '' ? Number(a.order) : 9999;
        const ordB = b.order !== '' ? Number(b.order) : 9999;
        return ordA - ordB;
      });
      return next.map((item, i) => ({ ...item, order: i + 1 }));
    });
    toast.success('Variants sorted by Order');
  };

  const handleAutoFillVariantEn = async (index: number) => {
    const clean = (variants[index]?.nameGu || '').trim();
    if (!clean) {
      toast.error('Please enter Variant Name in Gujarati first.');
      return;
    }

    setTranslatingEnIndex(index);
    try {
      const res = await autoTranslateToEnglish(clean);
      if (res.success && res.translated) {
        updateVariant(index, 'name', res.translated);
        onClearVariantNameError?.(index);
        toast.success(`Variant English filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate variant to English.');
      }
    } catch {
      toast.error('Failed to auto-translate variant name.');
    } finally {
      setTranslatingEnIndex(null);
    }
  };

  const handleAutoFillVariantGu = async (index: number) => {
    const clean = (variants[index]?.name || '').trim();
    if (!clean) {
      toast.error('Please enter Variant Name in English first.');
      return;
    }

    setTranslatingIndex(index);
    try {
      const res = await autoTranslateToGujarati(clean, 'variant');
      if (res.success && res.translated) {
        updateVariant(index, 'nameGu', res.translated);
        toast.success(`Variant Gujarati filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate variant.');
      }
    } catch {
      toast.error('Failed to auto-translate variant name.');
    } finally {
      setTranslatingIndex(null);
    }
  };

  const handleAutoFillAllVariantsGu = async () => {
    const hasNamedVariant = variants.some((v) => v.name.trim());
    if (!hasNamedVariant) {
      toast.error('Enter at least one Variant Name in English first.');
      return;
    }

    setIsTranslatingAll(true);
    try {
      const updated = await Promise.all(
        variants.map(async (v) => {
          const clean = v.name.trim();
          if (!clean) return v;
          const res = await autoTranslateToGujarati(clean, 'variant');
          if (res.success && res.translated) {
            return { ...v, nameGu: res.translated };
          }
          return v;
        })
      );
      setVariants(updated);
      toast.success('All variant Gujarati names filled!');
    } catch {
      toast.error('Failed to auto-translate variants.');
    } finally {
      setIsTranslatingAll(false);
    }
  };

  return (
    <div className="space-y-4 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <h2 className="text-base font-semibold text-slate-900">Variants (Optional)</h2>
        <div className="flex items-center gap-2">
          {variants.length > 1 && (
            <button
              type="button"
              onClick={sortByOrder}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 px-2.5 py-1.5 rounded-lg shadow-2xs transition-colors cursor-pointer"
              title="Sort variants by their Order #"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <span>Sort by Order</span>
            </button>
          )}
          {variants.length > 0 && (
            <button
              type="button"
              onClick={handleAutoFillAllVariantsGu}
              disabled={isTranslatingAll || translatingIndex !== null}
              className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isTranslatingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{isTranslatingAll ? 'Translating All...' : 'Auto-Fill All Gujarati'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={addVariant}
            className="flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Add Variant
          </button>
        </div>
      </div>

      {variants.length === 0 ? (
        <p className="text-sm text-slate-500 bg-slate-50 border border-slate-100 rounded-lg p-4 text-center">
          No variants added. Add variants for different packings like &quot;1 Box&quot; (20 Pcs) or &quot;1 Packet&quot;.
        </p>
      ) : (
        <div className="space-y-3">
          {variants.every((v) => v.isActive === false) && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold animate-in fade-in">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Warning:</span> No active variants available for customers to order. All variants are currently toggled to Inactive, so customers will not see any purchasing options in the public store!
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {variants.map((v, index) => {
            const isRowBusy = isTranslatingAll || translatingIndex === index || translatingEnIndex === index;
            const hasVariantNameError = variantNameErrors.includes(index);
            return (
              <div
                key={index}
                className="bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-3"
              >
                {/* Variant Header with Order Controls & Active / Deactive Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-800">Variant #{index + 1}</span>

                    {/* Order Number Input */}
                    <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-0.5 shadow-2xs">
                      <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                        Order:
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={v.order}
                        onChange={(e) => updateVariant(index, 'order', e.target.value)}
                        onBlur={sortByOrder}
                        className="w-8 text-center text-xs font-black text-slate-900 border-0 p-0 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        title="Display Order Number (e.g. 1 for Top)"
                      />
                    </div>

                    {/* Quick Move to Top Button */}
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => moveVariantToTop(index)}
                        className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 shadow-2xs transition-all inline-flex items-center gap-1 cursor-pointer active:scale-95"
                        title="Move this variant to Top"
                      >
                        <ArrowUp className="w-3 h-3 stroke-[2.5]" />
                        <span>Move to Top</span>
                      </button>
                    )}

                    {/* Up & Down Steppers */}
                    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white shadow-2xs">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveVariantUp(index)}
                        className="px-1.5 py-0.5 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:hover:bg-white cursor-pointer"
                        title="Move Up"
                        aria-label="Move Up"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === variants.length - 1}
                        onClick={() => moveVariantDown(index)}
                        className="px-1.5 py-0.5 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:hover:bg-white cursor-pointer border-l border-slate-200"
                        title="Move Down"
                        aria-label="Move Down"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                      v.isActive !== false
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-rose-50 text-rose-800 border-rose-300'
                    }`}>
                      {v.isActive !== false ? 'Active' : 'Deactive'}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeVariant(index)}
                      className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1 rounded-lg transition-colors cursor-pointer"
                      title="Remove variant"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Row 1: Variant English Name + Variant Gujarati Name with 1-Click Auto-Fill */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                        Variant Name (English)
                      </label>
                      <button
                        type="button"
                        onClick={() => handleAutoFillVariantEn(index)}
                        disabled={isRowBusy || !v.nameGu.trim()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        {translatingEnIndex === index ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{translatingEnIndex === index ? 'Translating...' : 'Auto-Fill English'}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={v.name}
                      onFocus={preventSelectAllOnFocus}
                      onChange={(e) => {
                        updateVariant(index, 'name', e.target.value);
                        if (e.target.value.trim()) onClearVariantNameError?.(index);
                      }}
                      placeholder="e.g. 1 Box / Small Pouch / 1 Pack"
                      className={`w-full rounded-lg border p-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                        hasVariantNameError
                          ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 focus:ring-red-500'
                          : 'border-slate-300 bg-white focus:ring-blue-500'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                        Variant Name (ગુજરાતી)
                      </label>
                      <button
                        type="button"
                        onClick={() => handleAutoFillVariantGu(index)}
                        disabled={isRowBusy || !v.name.trim()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        {translatingIndex === index ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{translatingIndex === index ? 'Translating...' : 'Auto-Fill Gujarati'}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={v.nameGu}
                      onFocus={preventSelectAllOnFocus}
                      onChange={(e) => {
                        updateVariant(index, 'nameGu', e.target.value);
                        if (e.target.value.trim()) onClearVariantNameError?.(index);
                      }}
                      placeholder="e.g. 1 બોક્સ / નાનું પાઉચ"
                      className={`w-full rounded-lg border p-2 text-sm leading-[1.5] text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all ${
                        hasVariantNameError
                          ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 focus:ring-red-500'
                          : 'border-slate-300 bg-white focus:ring-blue-500'
                      }`}
                    />
                  </div>
                </div>
                {hasVariantNameError && (
                  <p className="text-[11px] text-red-600 font-semibold -mt-1">
                    * Please enter either Variant Name (English) or Variant Name (ગુજરાતી).
                  </p>
                )}

                {/* Row 2: Pcs, MRP, Price & Status */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                      No. of Pcs
                    </label>
                    <input
                      type="text"
                      value={v.pieces}
                      onChange={(e) => updateVariant(index, 'pieces', e.target.value)}
                      placeholder="e.g. 20 Pcs"
                      className="w-full rounded-lg border border-slate-300 p-2 text-base sm:text-sm text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                      MRP / Pc (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={v.perPieceMrp}
                      onChange={(e) => updateVariant(index, 'perPieceMrp', e.target.value)}
                      placeholder="25.00"
                      className="w-full rounded-lg border border-slate-300 p-2 text-base sm:text-sm text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                        Price (₹){!v.priceNotAvailable ? ' *' : ''}
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(v.priceNotAvailable)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setVariants((prev) => {
                              const next = [...prev];
                              next[index] = {
                                ...next[index],
                                priceNotAvailable: checked,
                                ...(checked ? { price: '' } : {}),
                              };
                              return next;
                            });
                          }}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <span>N/A</span>
                      </label>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      required={!v.priceNotAvailable}
                      disabled={Boolean(v.priceNotAvailable)}
                      value={v.priceNotAvailable ? '' : v.price}
                      onChange={(e) => updateVariant(index, 'price', e.target.value)}
                      placeholder={v.priceNotAvailable ? 'N/A' : '500.00'}
                      className={`w-full rounded-lg border p-2 text-base sm:text-sm transition-all focus:outline-none ${
                        v.priceNotAvailable
                          ? 'border-amber-200 bg-amber-50/50 text-amber-700 placeholder-amber-600 font-bold cursor-not-allowed'
                          : 'border-slate-300 text-slate-900 bg-white placeholder-slate-400 focus:ring-2 focus:ring-blue-500'
                      }`}
                    />
                  </div>

                  {/* Status Dropdown (Active / Deactive) */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                      Status
                    </label>
                    <select
                      value={v.isActive !== false ? 'true' : 'false'}
                      onChange={(e) => updateVariant(index, 'isActive', e.target.value === 'true')}
                      className={`w-full rounded-lg border p-2 text-base sm:text-sm font-bold transition-all cursor-pointer ${
                        v.isActive !== false
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-rose-300 bg-rose-50 text-rose-800'
                      }`}
                    >
                      <option value="true">Active</option>
                      <option value="false">Deactive</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {(() => {
        const sortedVariantsForSubmit = [...variants]
          .sort((a, b) => {
            const ordA = a.order !== '' ? Number(a.order) : 9999;
            const ordB = b.order !== '' ? Number(b.order) : 9999;
            return ordA - ordB;
          })
          .map((v, i) => ({
            ...v,
            price: v.priceNotAvailable ? null : v.price,
            priceNotAvailable: Boolean(v.priceNotAvailable),
            order: Number(v.order) || i + 1,
          }));

        return (
          <input
            type="hidden"
            name="variants"
            value={JSON.stringify(sortedVariantsForSubmit)}
          />
        );
      })()}
    </div>
  );
}

