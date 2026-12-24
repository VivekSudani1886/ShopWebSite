'use client';

import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { autoTranslateToGujarati, autoTranslateToEnglish } from '@/lib/translateActions';
import { getProductName, getCategoryName } from '@/lib/catalogTranslations';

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

interface ProductBasicDetailsFieldsProps {
  categories: string[];
  categoryGuMap?: Record<string, string>;
  initialName?: string;
  initialNameGu?: string | null;
  initialCategory?: string | null;
  initialDescription?: string | null;
  initialIsActive?: boolean;
  hideStatusField?: boolean;
  hideHeading?: boolean;
  readOnlyFields?: boolean;
  nameError?: boolean;
  categoryError?: boolean;
  onClearNameError?: () => void;
  onClearCategoryError?: () => void;
}

export default function ProductBasicDetailsFields({
  categories,
  categoryGuMap = {},
  initialName = '',
  initialNameGu = '',
  initialCategory = '',
  initialDescription = '',
  initialIsActive = true,
  hideStatusField = false,
  hideHeading = false,
  readOnlyFields = false,
  nameError = false,
  categoryError = false,
  onClearNameError,
  onClearCategoryError,
}: ProductBasicDetailsFieldsProps) {
  const [productName, setProductName] = useState(initialName);

  // Pre-fill existing Gujarati name from DB or curated static dictionary for edit convenience
  const fallbackProdGu = initialName ? getProductName(initialName, 'gu', initialNameGu) : '';
  const resolvedInitialProdGu =
    initialNameGu?.trim() || (fallbackProdGu && fallbackProdGu !== initialName ? fallbackProdGu : '');
  const [productNameGu, setProductNameGu] = useState(resolvedInitialProdGu);
  const [isTranslatingProd, setIsTranslatingProd] = useState(false);
  const [isTranslatingProdEn, setIsTranslatingProdEn] = useState(false);

  const isExistingCategory = Boolean(initialCategory && categories.includes(initialCategory));
  const [selectedCategory, setSelectedCategory] = useState<string>(
    isExistingCategory
      ? (initialCategory as string)
      : initialCategory
      ? '__NEW__'
      : categories.length > 0
      ? ''
      : '__NEW__'
  );
  const [customCategory, setCustomCategory] = useState<string>(
    isExistingCategory ? '' : initialCategory || ''
  );

  const startingCategory = isExistingCategory
    ? (initialCategory as string)
    : initialCategory || '';

  const getStartingCategoryGu = (catName: string) => {
    if (!catName) return '';
    const gu = getCategoryName(catName, 'gu', categoryGuMap);
    return gu !== catName ? gu : '';
  };

  const [categoryGu, setCategoryGu] = useState<string>(getStartingCategoryGu(startingCategory));
  const [isTranslatingCat, setIsTranslatingCat] = useState(false);
  const [isTranslatingCatEn, setIsTranslatingCatEn] = useState(false);
  const [isActive, setIsActive] = useState<string>(initialIsActive ? 'true' : 'false');

  const finalCategory = selectedCategory === '__NEW__' ? customCategory : selectedCategory;

  const handleAutoFillProductEn = async () => {
    const clean = productNameGu.trim();
    if (!clean) {
      toast.error('Please enter Product Name in Gujarati first.');
      return;
    }

    setIsTranslatingProdEn(true);
    try {
      const res = await autoTranslateToEnglish(clean);
      if (res.success && res.translated) {
        setProductName(res.translated);
        toast.success(`English filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate to English.');
      }
    } catch {
      toast.error('Failed to auto-translate product name.');
    } finally {
      setIsTranslatingProdEn(false);
    }
  };

  const handleAutoFillCategoryEn = async () => {
    const clean = categoryGu.trim();
    if (!clean) {
      toast.error('Please enter Category Name in Gujarati first.');
      return;
    }

    setIsTranslatingCatEn(true);
    try {
      const res = await autoTranslateToEnglish(clean);
      if (res.success && res.translated) {
        setSelectedCategory('__NEW__');
        setCustomCategory(res.translated);
        toast.success(`Category English filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate category to English.');
      }
    } catch {
      toast.error('Failed to auto-translate category name.');
    } finally {
      setIsTranslatingCatEn(false);
    }
  };

  const handleAutoFillProductGu = async () => {
    const clean = productName.trim();
    if (!clean) {
      toast.error('Please enter Product Name in English first.');
      return;
    }

    setIsTranslatingProd(true);
    try {
      const res = await autoTranslateToGujarati(clean);
      if (res.success && res.translated) {
        setProductNameGu(res.translated);
        toast.success(`Gujarati filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate.');
      }
    } catch {
      toast.error('Failed to auto-translate product name.');
    } finally {
      setIsTranslatingProd(false);
    }
  };

  const handleAutoFillCategoryGu = async () => {
    const clean = finalCategory.trim();
    if (!clean) {
      toast.error('Please enter or select a Category name first.');
      return;
    }

    setIsTranslatingCat(true);
    try {
      const res = await autoTranslateToGujarati(clean);
      if (res.success && res.translated) {
        setCategoryGu(res.translated);
        toast.success(`Category Gujarati filled: ${res.translated}`);
      } else {
        toast.error(res.error || 'Could not auto-translate category.');
      }
    } catch {
      toast.error('Failed to auto-translate category name.');
    } finally {
      setIsTranslatingCat(false);
    }
  };

  return (
    <div className="space-y-4">
      {!hideHeading && (
        <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-2">
          Basic Details
        </h2>
      )}

      {/* Product Name (English) + Gujarati Name with 1-Click Auto-Fill */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="name" className="block text-sm font-medium text-slate-700">
              Product Name (English)
            </label>
            {!readOnlyFields && (
              <button
                type="button"
                onClick={handleAutoFillProductEn}
                disabled={isTranslatingProdEn || !productNameGu.trim()}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isTranslatingProdEn ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{isTranslatingProdEn ? 'Translating...' : 'Auto-Fill English'}</span>
              </button>
            )}
          </div>
          <input
            type="text"
            id="name"
            name="name"
            readOnly={readOnlyFields}
            value={productName}
            onFocus={preventSelectAllOnFocus}
            onChange={(e) => {
              if (readOnlyFields) return;
              setProductName(e.target.value);
              if (e.target.value.trim()) onClearNameError?.();
            }}
            className={`w-full rounded-lg border p-2.5 placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
              readOnlyFields
                ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed focus:ring-0'
                : nameError
                ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
            }`}
            placeholder="e.g. Vimal Pan Masala"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="nameGu" className="block text-sm font-medium text-slate-700">
              Product Name (ગુજરાતી)
            </label>
            {!readOnlyFields && (
              <button
                type="button"
                onClick={handleAutoFillProductGu}
                disabled={isTranslatingProd || !productName.trim()}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isTranslatingProd ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{isTranslatingProd ? 'Translating...' : 'Auto-Fill Gujarati'}</span>
              </button>
            )}
          </div>
          <input
            type="text"
            id="nameGu"
            name="nameGu"
            readOnly={readOnlyFields}
            value={productNameGu}
            onFocus={preventSelectAllOnFocus}
            onChange={(e) => {
              if (readOnlyFields) return;
              setProductNameGu(e.target.value);
              if (e.target.value.trim()) onClearNameError?.();
            }}
            className={`w-full rounded-lg border p-2.5 placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
              readOnlyFields
                ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed focus:ring-0'
                : nameError
                ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
            }`}
            placeholder="e.g. વિમલ પાન મસાલા"
          />
        </div>
      </div>
      <p className={`text-[11px] -mt-2 ${nameError ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
        * At least one product name (English or ગુજરાતી) is required.
      </p>

      {/* Category (English) + Category Gujarati Name with Option A Quick "+ New Category" Toggle */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-700">Category</span>
          {!readOnlyFields && categories.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (selectedCategory === '__NEW__') {
                  setSelectedCategory('');
                  setCustomCategory('');
                  setCategoryGu('');
                } else {
                  setSelectedCategory('__NEW__');
                  setCustomCategory('');
                  setCategoryGu('');
                }
                onClearCategoryError?.();
              }}
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md border transition-colors cursor-pointer ${
                selectedCategory === '__NEW__'
                  ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              {selectedCategory === '__NEW__' ? '← Select Existing' : '+ New Category'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 min-h-[24px]">
              <label htmlFor="category-select" className="block text-xs font-medium text-slate-600">
                English
              </label>
              {(selectedCategory === '__NEW__' || categories.length === 0) && !readOnlyFields && (
                <button
                  type="button"
                  onClick={handleAutoFillCategoryEn}
                  disabled={isTranslatingCatEn || !categoryGu.trim()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isTranslatingCatEn ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{isTranslatingCatEn ? 'Translating...' : 'Auto-Fill English'}</span>
                </button>
              )}
            </div>

          {categories.length > 0 && selectedCategory !== '__NEW__' ? (
            <select
              id="category-select"
              disabled={readOnlyFields}
              value={selectedCategory}
              onChange={(e) => {
                if (readOnlyFields) return;
                const val = e.target.value;
                setSelectedCategory(val);
                if (val === '') {
                  setCustomCategory('');
                  setCategoryGu('');
                } else {
                  setCustomCategory('');
                  setCategoryGu(getStartingCategoryGu(val));
                  onClearCategoryError?.();
                }
              }}
              className={`w-full rounded-lg border p-2.5 focus:outline-none focus:ring-2 focus:border-transparent transition-all font-medium ${
                readOnlyFields
                  ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                  : categoryError
                  ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                  : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
              }`}
            >
              <option value="">-- Select Category --</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              id="category-select"
              readOnly={readOnlyFields}
              value={customCategory}
              onChange={(e) => {
                if (readOnlyFields) return;
                setCustomCategory(e.target.value);
                if (e.target.value.trim()) onClearCategoryError?.();
              }}
              className={`w-full rounded-lg border p-2.5 placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                readOnlyFields
                  ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed focus:ring-0'
                  : categoryError
                  ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                  : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
              }`}
              placeholder="Type new category name (English)..."
            />
          )}

          <input type="hidden" name="category" value={finalCategory} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 min-h-[24px]">
            <label htmlFor="category-gu-select" className="block text-xs font-medium text-slate-600">
              ગુજરાતી
            </label>
            {!readOnlyFields && (
              <button
                type="button"
                onClick={handleAutoFillCategoryGu}
                disabled={isTranslatingCat || !finalCategory.trim()}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                {isTranslatingCat ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>{isTranslatingCat ? 'Translating...' : 'Auto-Fill Gujarati'}</span>
              </button>
            )}
          </div>
          {categories.length > 0 && selectedCategory !== '__NEW__' ? (
            <div className="space-y-2">
              <select
                id="category-gu-select"
                disabled={readOnlyFields}
                value={selectedCategory}
                onChange={(e) => {
                  if (readOnlyFields) return;
                  const val = e.target.value;
                  setSelectedCategory(val);
                  if (val === '') {
                    setCustomCategory('');
                    setCategoryGu('');
                  } else {
                    setCustomCategory('');
                    setCategoryGu(getStartingCategoryGu(val));
                    onClearCategoryError?.();
                  }
                }}
                className={`w-full rounded-lg border p-2.5 focus:outline-none focus:ring-2 focus:border-transparent transition-all font-medium ${
                  readOnlyFields
                    ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                    : categoryError
                    ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                    : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
                }`}
              >
                <option value="">-- કેટેગરી પસંદ કરો --</option>
                {categories.map((c) => {
                  const gu = getStartingCategoryGu(c);
                  return (
                    <option key={c} value={c}>
                      {gu || c}
                    </option>
                  );
                })}
              </select>

              {selectedCategory !== '' && !getStartingCategoryGu(selectedCategory) && (
                <input
                  type="text"
                  id="categoryGu"
                  readOnly={readOnlyFields}
                  value={categoryGu}
                  onChange={(e) => {
                    if (readOnlyFields) return;
                    setCategoryGu(e.target.value);
                    if (e.target.value.trim()) onClearCategoryError?.();
                  }}
                  className={`w-full rounded-lg border p-2.5 placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                    readOnlyFields
                      ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed focus:ring-0'
                      : categoryError
                      ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                      : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
                  }`}
                  placeholder="નવી કેટેગરીનું નામ (ગુજરાતી)..."
                />
              )}
            </div>
          ) : (
            <input
              type="text"
              id="categoryGu"
              readOnly={readOnlyFields}
              value={categoryGu}
              onChange={(e) => {
                if (readOnlyFields) return;
                setCategoryGu(e.target.value);
                if (e.target.value.trim()) onClearCategoryError?.();
              }}
              className={`w-full rounded-lg border p-2.5 placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                readOnlyFields
                  ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed focus:ring-0'
                  : categoryError
                  ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40 text-slate-900 focus:ring-red-500'
                  : 'border-slate-300 bg-white text-slate-900 focus:ring-blue-500'
              }`}
              placeholder="નવી કેટેગરીનું નામ (ગુજરાતી)..."
            />
          )}

          <input type="hidden" name="categoryGu" value={categoryGu} />
        </div>
        </div>
      </div>
      <p className={`text-[11px] -mt-2 ${categoryError ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
        * At least one category name (English or ગુજરાતી) is required.
      </p>

      {/* Description (Left) + Product Status Active / Deactive (Right) */}
      {!hideStatusField && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="description" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="description"
              name="description"
              rows={2}
              defaultValue={initialDescription || ''}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
              placeholder="Short description..."
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="isActive" className="block text-sm font-medium text-slate-700">
              Product Status
            </label>
            <select
              id="isActive"
              name="isActive"
              value={isActive}
              onChange={(e) => setIsActive(e.target.value)}
              className={`w-full rounded-lg border p-2.5 focus:outline-none focus:ring-2 focus:border-transparent transition-all font-bold ${
                isActive === 'true'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 focus:ring-emerald-500'
                  : 'border-red-300 bg-red-50 text-red-800 focus:ring-red-500'
              }`}
            >
              <option value="true" className="bg-white text-emerald-700 font-bold">
                Active
              </option>
              <option value="false" className="bg-white text-red-700 font-bold">
                Deactive
              </option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

