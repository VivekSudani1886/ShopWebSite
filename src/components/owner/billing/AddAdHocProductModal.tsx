'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Plus, Save, PackagePlus, AlertCircle, Loader2, Sparkles, Search, ChevronDown, Check } from 'lucide-react';
import { createAdHocBillingProduct, BillingProductVariant, BillingProductOption } from '@/lib/billingActions';
import { autoTranslateToGujarati, autoTranslateToEnglish } from '@/lib/translateActions';
import { useLanguage } from '@/components/LanguageProvider';
import { toast } from 'sonner';
import ProductBasicDetailsFields from '@/components/owner/ProductBasicDetailsFields';

export interface AdHocProductCreatedResult {
  id: string;
  name: string;
  nameGu?: string | null;
  category: string | null;
  price: number | null;
  isActive: boolean;
  variant: BillingProductVariant;
  quantity: number;
}

interface AddAdHocProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: string[];
  categoryGuMap?: Record<string, string>;
  existingProducts?: BillingProductOption[];
  billLang?: 'en' | 'gu';
  initialProduct?: {
    name: string;
    nameGu?: string | null;
    category?: string | null;
  } | null;
  onProductCreated: (result: AdHocProductCreatedResult, addToBill: boolean) => void;
}

export default function AddAdHocProductModal({
  isOpen,
  onClose,
  categories = [],
  categoryGuMap = {},
  existingProducts = [],
  billLang,
  initialProduct = null,
  onProductCreated,
}: AddAdHocProductModalProps) {
  const { lang: siteLang } = useLanguage();
  const isGu = (billLang || siteLang) === 'gu';

  const formRef = useRef<HTMLFormElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [formKey, setFormKey] = useState(0);
  const [selectedExistingId, setSelectedExistingId] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [activePreset, setActivePreset] = useState<{
    name: string;
    nameGu?: string | null;
    category?: string | null;
  } | null>(null);

  const [variantName, setVariantName] = useState('');
  const [variantNameGu, setVariantNameGu] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [mrp, setMrp] = useState('');
  const [pcs, setPcs] = useState('');

  const [isTranslatingVar, setIsTranslatingVar] = useState(false);
  const [isTranslatingVarEn, setIsTranslatingVarEn] = useState(false);

  const [nameError, setNameError] = useState(false);
  const [categoryError, setCategoryError] = useState(false);
  const [variantError, setVariantError] = useState(false);
  const [priceError, setPriceError] = useState(false);
  const [qtyError, setQtyError] = useState(false);

  const [submittingMode, setSubmittingMode] = useState<'save' | 'bill' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialProduct) {
      const matched = existingProducts.find((p) => p.name === initialProduct.name);
      setSelectedExistingId(matched?.id || '');
      setActivePreset(initialProduct);
    } else {
      setSelectedExistingId('');
      setActivePreset(null);
    }
    setIsDropdownOpen(false);
    setProductSearch('');
    setFormKey((k) => k + 1);
    setError(null);
    setNameError(false);
    setCategoryError(false);
    setVariantError(false);
    setPriceError(false);
    setQtyError(false);
    setVariantName('');
    setVariantNameGu('');
    setUnitPrice('');
    setQuantity('1');
    setMrp('');
    setPcs('');
  }, [isOpen, initialProduct, existingProducts]);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  const groupedExistingProducts = useMemo(() => {
    const catOrderMap = new Map(categories.map((c, idx) => [c, idx]));
    const groups = new Map<string, BillingProductOption[]>();
    const q = productSearch.trim().toLowerCase();

    for (const p of existingProducts) {
      const cat = (p.category || '').trim() || 'Uncategorized';
      const catGu = categoryGuMap[cat] || '';
      if (q) {
        const matchName = p.name?.toLowerCase().includes(q);
        const matchGu = p.nameGu?.toLowerCase().includes(q);
        const matchCat = cat.toLowerCase().includes(q) || catGu.toLowerCase().includes(q);
        if (!matchName && !matchGu && !matchCat) continue;
      }
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(p);
    }

    const sortedCategories = Array.from(groups.keys()).sort((a, b) => {
      const oa = catOrderMap.has(a) ? catOrderMap.get(a)! : Number.MAX_SAFE_INTEGER;
      const ob = catOrderMap.has(b) ? catOrderMap.get(b)! : Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return a.localeCompare(b, undefined, { sensitivity: 'base' });
    });

    return sortedCategories.map((cat) => ({
      category: cat,
      label: isGu ? (categoryGuMap[cat] || cat) : cat,
      products: groups
        .get(cat)!
        .slice()
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' })),
    }));
  }, [existingProducts, categories, categoryGuMap, isGu, productSearch]);

  if (!isOpen) return null;

  const isSubmitting = submittingMode !== null;
  const isAddingVariantToExisting = Boolean(activePreset || selectedExistingId);

  const handleSelectExistingProduct = (prodId: string) => {
    setSelectedExistingId(prodId);
    setError(null);
    setNameError(false);
    setCategoryError(false);
    if (!prodId) {
      setActivePreset(null);
    } else {
      const found = existingProducts.find((p) => p.id === prodId);
      if (found) {
        setActivePreset({
          name: found.name,
          nameGu: found.nameGu,
          category: found.category,
        });
      }
    }
    setFormKey((k) => k + 1);
  };

  const handleTranslateVariantEn = async () => {
    const clean = variantNameGu.trim();
    if (!clean) {
      toast.error(isGu ? 'પહેલા ગુજરાતી વેરિઅન્ટ લખો.' : 'Please enter Gujarati variant first.');
      return;
    }
    setIsTranslatingVarEn(true);
    try {
      const res = await autoTranslateToEnglish(clean);
      if (res.success && res.translated) {
        setVariantName(res.translated);
        setVariantError(false);
        toast.success(isGu ? `અંગ્રેજી વેરિઅન્ટ ઉમેરાયું: ${res.translated}` : `English filled: ${res.translated}`);
      } else {
        toast.error(res.error || (isGu ? 'અનુવાદ થઈ શક્યો નથી.' : 'Could not translate.'));
      }
    } catch {
      toast.error(isGu ? 'અનુવાદમાં ભૂલ આવી.' : 'Failed to translate.');
    } finally {
      setIsTranslatingVarEn(false);
    }
  };

  const handleTranslateVariant = async () => {
    const clean = variantName.trim();
    if (!clean) {
      toast.error(isGu ? 'પહેલા વેરિઅન્ટનું નામ લખો.' : 'Please enter the variant name first.');
      return;
    }
    setIsTranslatingVar(true);
    try {
      const res = await autoTranslateToGujarati(clean, 'variant');
      if (res.success && res.translated) {
        setVariantNameGu(res.translated);
        setVariantError(false);
        toast.success(isGu ? `ગુજરાતી વેરિઅન્ટ ઉમેરાયું: ${res.translated}` : `Gujarati filled: ${res.translated}`);
      } else {
        toast.error(res.error || (isGu ? 'અનુવાદ થઈ શક્યો નથી.' : 'Could not translate.'));
      }
    } catch {
      toast.error(isGu ? 'અનુવાદમાં ભૂલ આવી.' : 'Failed to translate.');
    } finally {
      setIsTranslatingVar(false);
    }
  };

  const submitWithMode = async (addToBill: boolean) => {
    if (!formRef.current || isSubmitting) return;
    setError(null);

    const fd = new FormData(formRef.current);
    const rawName = String(fd.get('name') || '').trim();
    const rawNameGu = String(fd.get('nameGu') || '').trim();
    const rawCategory = String(fd.get('category') || '').trim();
    const rawCategoryGu = String(fd.get('categoryGu') || '').trim();

    const hasNameErr = !rawName && !rawNameGu;
    const hasCatErr = !rawCategory && !rawCategoryGu;
    const rawVar = variantName.trim();
    const rawVarGu = variantNameGu.trim();
    const hasVarErr = !rawVar && !rawVarGu;

    const priceNum = parseFloat(unitPrice.trim());
    const hasPriceErr = isNaN(priceNum) || priceNum < 0;

    const qtyNum = addToBill ? parseInt(quantity.trim(), 10) : 1;
    const hasQtyErr = addToBill && (isNaN(qtyNum) || qtyNum <= 0);

    setNameError(hasNameErr);
    setCategoryError(hasCatErr);
    setVariantError(hasVarErr);
    setPriceError(hasPriceErr);
    setQtyError(hasQtyErr);

    if (hasNameErr) {
      setError(isGu ? 'કૃપા કરીને પ્રોડક્ટનું નામ (અંગ્રેજી અથવા ગુજરાતી) દાખલ કરો.' : 'Please enter Product Name in English or Gujarati.');
      return;
    }
    if (hasCatErr) {
      setError(isGu ? 'કૃપા કરીને કેટેગરી (અંગ્રેજી અથવા ગુજરાતી) પસંદ કરો/દાખલ કરો.' : 'Please select or enter Category in English or Gujarati.');
      return;
    }
    if (hasVarErr) {
      setError(isGu ? 'કૃપા કરીને વેરિઅન્ટ / પેકિંગ (અંગ્રેજી અથવા ગુજરાતી) લખો.' : 'Please enter Variant / Pack Name in English or Gujarati.');
      return;
    }
    if (hasPriceErr) {
      setError(isGu ? 'કૃપા કરીને યોગ્ય ભાવ / દર દાખલ કરો.' : 'Please enter a valid unit rate / price (₹).');
      return;
    }
    if (hasQtyErr) {
      setError(isGu ? 'જથ્થો ઓછામાં ઓછો ૧ હોવો જોઈએ.' : 'Quantity must be at least 1.');
      return;
    }

    const cleanName = rawName || rawNameGu;
    const resolvedCategory = rawCategory || rawCategoryGu;
    const cleanVariant = rawVar || rawVarGu;

    setSubmittingMode(addToBill ? 'bill' : 'save');
    try {
      const res = await createAdHocBillingProduct({
        name: cleanName,
        nameGu: rawNameGu || undefined,
        category: resolvedCategory,
        categoryGu: rawCategoryGu || categoryGuMap[resolvedCategory] || undefined,
        variantName: cleanVariant,
        variantNameGu: rawVarGu || undefined,
        price: priceNum,
        quantity: qtyNum,
        mrp: mrp.trim() || undefined,
        pcs: pcs.trim() || undefined,
      });

      if (res.success && res.product) {
        toast.success(
          addToBill
            ? isGu
              ? `"${cleanName} (${cleanVariant})" સેવ થઈ બિલમાં ઉમેરાઈ ગયું!`
              : `"${cleanName} (${cleanVariant})" saved & added to bill!`
            : isGu
            ? `"${cleanName} (${cleanVariant})" નિષ્ક્રિય તરીકે સેવ થઈ ગયું!`
            : `"${cleanName} (${cleanVariant})" saved (Deactive)!`
        );
        onProductCreated(res.product as AdHocProductCreatedResult, addToBill);
        onClose();
      } else {
        setError(res.error || (isGu ? 'પ્રોડક્ટ ઉમેરવામાં ભૂલ આવી.' : 'Failed to save product.'));
      }
    } catch (err: any) {
      setError(err?.message || (isGu ? 'અજાણી ભૂલ આવી.' : 'Unexpected error occurred.'));
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 flex flex-col animate-in zoom-in-95 duration-150 max-h-[94vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-50 via-white to-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shadow-2xs">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 leading-tight">
                {isAddingVariantToExisting
                  ? (isGu ? 'હાલની પ્રોડક્ટમાં વેરિઅન્ટ ઉમેરો' : 'Add Variant to Existing Product')
                  : (isGu ? 'નવી પ્રોડક્ટ / વેરિઅન્ટ ઉમેરો' : 'Add Product / Variant')}
              </h3>
              <span className="text-[11px] font-semibold text-amber-700">
                {isGu
                  ? '(નિષ્ક્રિય તરીકે સેવ થશે)'
                  : '(Saved as Deactive)'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="adhoc-product-form"
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            submitWithMode(true);
          }}
          className="overflow-y-auto p-3.5 sm:p-4 space-y-3 flex-1 font-sans"
        >
          {error && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Searchable Existing Product Dropdown (Grouped & Highlighted by Category) */}
          {existingProducts.length > 0 && (
            <div ref={dropdownRef} className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200/80 space-y-1 relative">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-indigo-950">
                  {isGu
                    ? 'હાલની પ્રોડક્ટ શોધો / પસંદ કરો (અથવા નીચે નવું લખો)'
                    : 'Search / Select Existing Product (to add a variant)'}
                </label>
                {selectedExistingId && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectExistingProduct('');
                      setIsDropdownOpen(false);
                      setProductSearch('');
                    }}
                    className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                  >
                    {isGu ? '+ નવી પ્રોડક્ટ લખો' : '+ New Product'}
                  </button>
                )}
              </div>

              {/* Trigger Button */}
              <button
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 flex items-center justify-between gap-2 hover:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer text-left"
              >
                <span className="truncate">
                  {selectedExistingId
                    ? (() => {
                        const sel = existingProducts.find((p) => p.id === selectedExistingId);
                        if (!sel) return isGu ? 'પસંદ કરેલ પ્રોડક્ટ' : 'Selected Product';
                        return isGu && sel.nameGu
                          ? `${sel.nameGu} (${sel.name})`
                          : sel.nameGu
                          ? `${sel.name} (${sel.nameGu})`
                          : sel.name;
                      })()
                    : (isGu ? '-- નવી પ્રોડક્ટ ઉમેરો (અથવા અહીંથી શોધો) --' : '-- Add New Product (or search existing) --')}
                </span>
                <ChevronDown className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Searchable Dropdown Panel */}
              {isDropdownOpen && (
                <div className="absolute left-3 right-3 top-full mt-1 z-30 rounded-xl border border-indigo-200 bg-white shadow-2xl overflow-hidden">
                  {/* Search Box */}
                  <div className="p-2 border-b border-slate-100 bg-slate-50">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder={isGu ? 'પ્રોડક્ટ અથવા કેટેગરી શોધો...' : 'Search product or category...'}
                        className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1.5 text-base sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      {productSearch && (
                        <button
                          type="button"
                          onClick={() => setProductSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Options List */}
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectExistingProduct('');
                        setIsDropdownOpen(false);
                        setProductSearch('');
                      }}
                      className={`w-full px-3 py-2 text-left text-xs font-bold flex items-center justify-between hover:bg-blue-50 cursor-pointer ${
                        !selectedExistingId ? 'bg-blue-50/80 text-blue-700' : 'text-blue-700'
                      }`}
                    >
                      <span>{isGu ? '+ નવી પ્રોડક્ટ ઉમેરો' : '+ Add New Product'}</span>
                      {!selectedExistingId && <Check className="h-3.5 w-3.5" />}
                    </button>

                    {groupedExistingProducts.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-slate-400 font-medium">
                        {isGu ? 'કોઈ પ્રોડક્ટ મળી નથી' : 'No matching products found'}
                      </div>
                    ) : (
                      groupedExistingProducts.map((group) => (
                        <div key={group.category}>
                          {/* Highlighted Category Partition Header */}
                          <div className="sticky top-0 z-10 bg-indigo-50 px-3 py-1.5 text-[11px] font-extrabold text-indigo-800 uppercase tracking-wider border-y border-indigo-100 flex items-center justify-between">
                            <span>{group.label}</span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                              {group.products.length}
                            </span>
                          </div>
                          {group.products.map((p) => {
                            const isSelected = selectedExistingId === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  handleSelectExistingProduct(p.id);
                                  setIsDropdownOpen(false);
                                  setProductSearch('');
                                }}
                                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-indigo-600 text-white font-bold'
                                    : 'text-slate-800 hover:bg-slate-50 font-medium'
                                }`}
                              >
                                <span className="truncate">
                                  {isGu && p.nameGu
                                    ? `${p.nameGu} (${p.name})`
                                    : p.nameGu
                                    ? `${p.name} (${p.nameGu})`
                                    : p.name}
                                </span>
                                {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <ProductBasicDetailsFields
            key={formKey}
            categories={categories}
            categoryGuMap={categoryGuMap}
            initialName={activePreset?.name || ''}
            initialNameGu={activePreset?.nameGu || ''}
            initialCategory={activePreset?.category || ''}
            hideStatusField={true}
            hideHeading={true}
            readOnlyFields={isAddingVariantToExisting}
            nameError={nameError}
            categoryError={categoryError}
            onClearNameError={() => setNameError(false)}
            onClearCategoryError={() => setCategoryError(false)}
          />

          {/* Variant / Packing Details */}
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 block">
              {isGu ? 'વેરિઅન્ટ / પેકિંગ વિગતો' : 'Variant / Pack Details'}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {isGu ? 'વેરિઅન્ટ / પેકિંગ (અંગ્રેજી)' : 'Variant / Pack Name (English)'}
                  </label>
                  <button
                    type="button"
                    onClick={handleTranslateVariantEn}
                    disabled={isTranslatingVarEn || !variantNameGu.trim()}
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isTranslatingVarEn ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{isTranslatingVarEn ? (isGu ? 'અનુવાદ...' : 'Translating...') : (isGu ? 'અંગ્રેજી કરો' : 'Auto-Fill English')}</span>
                  </button>
                </div>
                <input
                  type="text"
                  placeholder={isGu ? 'દા.ત. 1 Packet, 1 Box, 500 gm' : 'e.g. 1 Packet, 1 Box, 500 gm'}
                  value={variantName}
                  onChange={(e) => {
                    setVariantName(e.target.value);
                    if (e.target.value.trim()) setVariantError(false);
                  }}
                  className={`w-full px-3 py-2 text-xs sm:text-sm rounded-lg border focus:outline-none focus:ring-2 ${
                    variantError
                      ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 focus:ring-red-500'
                      : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-blue-500/20'
                  }`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {isGu ? 'વેરિઅન્ટ (ગુજરાતી)' : 'Variant Name (ગુજરાતી)'}
                  </label>
                  <button
                    type="button"
                    onClick={handleTranslateVariant}
                    disabled={isTranslatingVar || !variantName.trim()}
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isTranslatingVar ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{isTranslatingVar ? (isGu ? 'અનુવાદ...' : 'Translating...') : (isGu ? 'ગુજરાતી કરો' : 'Auto-Fill Gujarati')}</span>
                  </button>
                </div>
                <input
                  type="text"
                  placeholder={isGu ? 'દા.ત. ૧ પેકેટ, ૧ બોક્સ, ૫૦૦ ગ્રામ' : 'e.g. ૧ પેકેટ, ૧ બોક્સ'}
                  value={variantNameGu}
                  onChange={(e) => {
                    setVariantNameGu(e.target.value);
                    if (e.target.value.trim()) setVariantError(false);
                  }}
                  className={`w-full px-3 py-2 text-xs sm:text-sm rounded-lg border focus:outline-none focus:ring-2 ${
                    variantError
                      ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 focus:ring-red-500'
                      : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-blue-500/20'
                  }`}
                />
              </div>
            </div>
            <p className={`text-[11px] ${variantError ? 'text-red-600 font-bold' : 'text-slate-500'}`}>
              {isGu ? '* અંગ્રેજી અથવા ગુજરાતી — કોઈપણ એક વેરિઅન્ટ નામ જરૂરી છે.' : '* Either English or Gujarati variant name is required.'}
            </p>

            {/* Price, Quantity, MRP, Pcs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isGu ? 'દર / ભાવ *' : 'Unit Price *'}
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="120"
                    value={unitPrice}
                    onChange={(e) => {
                      setUnitPrice(e.target.value);
                      if (e.target.value.trim()) setPriceError(false);
                    }}
                    className={`w-full pl-6 pr-2.5 py-2 text-xs sm:text-sm font-bold rounded-lg border focus:outline-none focus:ring-2 ${
                      priceError
                        ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 focus:ring-red-500'
                        : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-blue-500/20'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isGu ? 'જથ્થો *' : 'Quantity *'}
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="1"
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    if (e.target.value.trim()) setQtyError(false);
                  }}
                  className={`w-full px-2.5 py-2 text-xs sm:text-sm font-bold rounded-lg border focus:outline-none focus:ring-2 ${
                    qtyError
                      ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 focus:ring-red-500'
                      : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-blue-500/20'
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  {isGu ? 'MRP (વૈકલ્પિક)' : 'MRP (Optional)'}
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="text"
                    placeholder="150"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="w-full pl-6 pr-2.5 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  {isGu ? 'પેક દીઠ નંગ (વૈકલ્પિક)' : 'Pcs / Pack (Optional)'}
                </label>
                <input
                  type="text"
                  placeholder={isGu ? 'દા.ત. ૨૦ નંગ' : '20 pcs'}
                  value={pcs}
                  onChange={(e) => setPcs(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {parseFloat(unitPrice) > 0 && parseInt(quantity, 10) > 0 && (
              <div className="pt-1.5 border-t border-slate-200/80 flex items-center justify-between text-xs font-bold text-slate-700">
                <span>{isGu ? 'કુલ રકમ:' : 'Line Total:'}</span>
                <span className="font-extrabold text-blue-700 text-sm">
                  ₹{(parseFloat(unitPrice) * parseInt(quantity, 10)).toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>
        </form>

        {/* Pinned Footer Controls (Always visible, never requires scrolling): Cancel | Save Only | Save & Add to Bill */}
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/80 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            {isGu ? 'રદ કરો' : 'Cancel'}
          </button>

          <button
            type="button"
            onClick={() => submitWithMode(false)}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-xl shadow-2xs transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            {submittingMode === 'save' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{isGu ? 'સેવ થાય છે...' : 'Saving...'}</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>
                  {isAddingVariantToExisting
                    ? (isGu ? 'ફક્ત વેરિઅન્ટ સેવ કરો' : 'Save Variant Only')
                    : (isGu ? 'ફક્ત પ્રોડક્ટ સેવ કરો' : 'Save Product Only')}
                </span>
              </>
            )}
          </button>

          <button
            type="submit"
            form="adhoc-product-form"
            disabled={isSubmitting}
            className="px-5 py-2 text-xs sm:text-sm font-extrabold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            {submittingMode === 'bill' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isGu ? 'બિલમાં ઉમેરાય છે...' : 'Saving & Adding...'}</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>{isGu ? 'સેવ અને બિલમાં ઉમેરો' : 'Save & Add to Bill'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
