'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Check,
  Loader2,
  RotateCcw,
  Save,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { extractVariantDisplayParts } from '@/lib/variantDisplay';
import {
  bulkUpdateProductPricesAction,
  type BulkProductPriceUpdate,
} from '@/app/owner/products/actions';

export interface BulkPriceVariantItem {
  index: number;
  name: string;
  nameGu?: string;
  price: number | null;
  costPrice: number | null;
  isActive: boolean;
  pieces?: string | null;
  perPieceMrp?: string | null;
}

export interface BulkPriceProductItem {
  id: string;
  name: string;
  nameGu: string | null;
  category: string;
  categoryGu?: string | null;
  isActive: boolean;
  price: number | null;
  costPrice: number | null;
  variants: BulkPriceVariantItem[];
}

interface EditableRow {
  rowKey: string;
  productId: string;
  variantIndex: number | null;
  name: string;
  nameGu: string | null;
  variantLabel: string | null;
  pcsTag: string | null;
  mrpLabel: string | null;
  category: string;
  isActive: boolean;
  origCost: string;
  origSell: string;
}

interface BulkPriceUpdateClientProps {
  products: BulkPriceProductItem[];
  categories: string[];
}

function toInputStr(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(Number(val))) return '';
  return String(Number(val));
}

function parseNullableNum(str: string): number | null {
  const trimmed = str.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return isNaN(num) ? null : num;
}

export default function BulkPriceUpdateClient({
  products,
  categories,
}: BulkPriceUpdateClientProps) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isGu = lang === 'gu';

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [onlyActive, setOnlyActive] = useState(true);
  const [showCostCol, setShowCostCol] = useState(false);
  const [showProfitCol, setShowProfitCol] = useState(false);
  const [edits, setEdits] = useState<Record<string, { cost?: string; sell?: string }>>({});
  const [isSaving, setIsSaving] = useState(false);

  const rows: EditableRow[] = useMemo(() => {
    const list: EditableRow[] = [];
    for (const p of products) {
      if (p.variants.length > 0) {
        for (const v of p.variants) {
          const rawVarName = isGu && v.nameGu ? v.nameGu : v.name;
          const parts = extractVariantDisplayParts(rawVarName, v.pieces, isGu ? 'gu' : 'en');
          list.push({
            rowKey: `${p.id}::v::${v.index}`,
            productId: p.id,
            variantIndex: v.index,
            name: p.name,
            nameGu: p.nameGu,
            variantLabel: parts.packLabel || rawVarName,
            pcsTag: parts.pcsTag || null,
            mrpLabel: v.perPieceMrp ? `₹${v.perPieceMrp}` : null,
            category: p.category,
            isActive: p.isActive && v.isActive,
            origCost: toInputStr(v.costPrice),
            origSell: toInputStr(v.price),
          });
        }
      } else {
        list.push({
          rowKey: `${p.id}::base`,
          productId: p.id,
          variantIndex: null,
          name: p.name,
          nameGu: p.nameGu,
          variantLabel: null,
          pcsTag: null,
          mrpLabel: null,
          category: p.category,
          isActive: p.isActive,
          origCost: toInputStr(p.costPrice),
          origSell: toInputStr(p.price),
        });
      }
    }
    return list;
  }, [products, isGu]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyActive && !r.isActive) return false;
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false;
      if (q) {
        const hay = `${r.name} ${r.nameGu || ''} ${r.variantLabel || ''} ${r.pcsTag || ''} ${r.mrpLabel || ''} ${r.origSell} ${r.origCost} ${r.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, selectedCategory, onlyActive]);

  const groupedByCategory = useMemo(() => {
    const orderMap = new Map(categories.map((c, idx) => [c, idx]));
    const catMap = new Map<string, EditableRow[]>();

    for (const r of filteredRows) {
      const cat = r.category || 'Uncategorized';
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat)!.push(r);
    }

    return Array.from(catMap.entries())
      .sort(([a], [b]) => {
        const idxA = orderMap.has(a) ? orderMap.get(a)! : 9999;
        const idxB = orderMap.has(b) ? orderMap.get(b)! : 9999;
        if (idxA !== idxB) return idxA - idxB;
        return a.localeCompare(b);
      })
      .map(([category, catRows]) => {
        // Group consecutive rows by productId so all variants of one product share light/dark shade
        const productGroups: Array<{ productId: string; rows: EditableRow[] }> = [];
        for (const r of catRows) {
          const last = productGroups[productGroups.length - 1];
          if (last && last.productId === r.productId) {
            last.rows.push(r);
          } else {
            productGroups.push({ productId: r.productId, rows: [r] });
          }
        }
        return { category, totalRows: catRows.length, productGroups };
      });
  }, [filteredRows, categories]);

  const dirtyRows = useMemo(() => {
    return rows.filter((r) => {
      const e = edits[r.rowKey];
      if (!e) return false;
      const curCost = e.cost !== undefined ? e.cost.trim() : r.origCost;
      const curSell = e.sell !== undefined ? e.sell.trim() : r.origSell;
      return curCost !== r.origCost || curSell !== r.origSell;
    });
  }, [rows, edits]);

  const handleFieldChange = (rowKey: string, field: 'cost' | 'sell', value: string) => {
    setEdits((prev) => ({
      ...prev,
      [rowKey]: {
        ...prev[rowKey],
        [field]: value,
      },
    }));
  };

  const handleSaveAll = async () => {
    if (dirtyRows.length === 0 || isSaving) return;

    const byProduct = new Map<string, BulkProductPriceUpdate>();
    for (const r of dirtyRows) {
      const e = edits[r.rowKey] || {};
      const nextCost = parseNullableNum(e.cost !== undefined ? e.cost : r.origCost);
      const nextSell = parseNullableNum(e.sell !== undefined ? e.sell : r.origSell);

      if (!byProduct.has(r.productId)) {
        byProduct.set(r.productId, { productId: r.productId });
      }
      const entry = byProduct.get(r.productId)!;

      if (r.variantIndex === null) {
        if (e.cost !== undefined) entry.costPrice = nextCost;
        if (e.sell !== undefined) entry.price = nextSell;
      } else {
        if (!entry.variantUpdates) entry.variantUpdates = [];
        entry.variantUpdates.push({
          index: r.variantIndex,
          ...(e.cost !== undefined ? { costPrice: nextCost } : {}),
          ...(e.sell !== undefined ? { price: nextSell } : {}),
        });
      }
    }

    setIsSaving(true);
    try {
      const res = await bulkUpdateProductPricesAction(Array.from(byProduct.values()));
      if (res.success) {
        toast.success(
          isGu
            ? `${res.updatedCount} પ્રોડક્ટના ભાવ સફળતાપૂર્વક અપડેટ થયા.`
            : `Updated prices for ${res.updatedCount} product(s).`
        );
        setEdits({});
        router.refresh();
      } else {
        toast.error(res.error || 'Failed to update prices');
      }
    } catch {
      toast.error('Failed to update prices');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Sticky Top Action Bar */}
      <div className="sticky top-14 lg:top-16 z-20 bg-white/95 backdrop-blur-md rounded-xl sm:rounded-2xl border border-slate-200 p-2 sm:p-3 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
            <Link
              href="/owner"
              className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
              title={isGu ? 'ડેશબોર્ડ પર જાઓ' : 'Back to Dashboard'}
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>

            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isGu ? 'પ્રોડક્ટ અથવા ભાવ શોધો...' : 'Search product or price...'}
                className="w-full pl-8 sm:pl-9 pr-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-[11px] sm:text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="max-w-[125px] sm:max-w-[190px] rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-semibold text-slate-700 focus:border-blue-500 focus:outline-none truncate shrink-0"
            >
              <option value="ALL">{isGu ? 'બધી કેટેગરી' : 'All Categories'}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-1.5 sm:gap-2 shrink-0">
            <div className="grid grid-cols-3 sm:flex items-center gap-1 sm:gap-1.5">
              <label className="inline-flex items-center justify-center sm:justify-start gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-[10.5px] sm:text-xs font-bold text-slate-700 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={onlyActive}
                  onChange={(e) => setOnlyActive(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{isGu ? 'ચાલુ' : 'Active'}</span>
              </label>

              <label className="inline-flex items-center justify-center sm:justify-start gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-[10.5px] sm:text-xs font-bold text-slate-700 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showCostCol}
                  onChange={(e) => setShowCostCol(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{isGu ? 'કોસ્ટ' : 'Cost Price'}</span>
              </label>

              <label className="inline-flex items-center justify-center sm:justify-start gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-[10.5px] sm:text-xs font-bold text-slate-700 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showProfitCol}
                  onChange={(e) => setShowProfitCol(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{isGu ? 'નફો' : 'Profit'}</span>
              </label>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {dirtyRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setEdits({})}
                  disabled={isSaving}
                  title={isGu ? 'રદ કરો' : 'Reset'}
                  className="inline-flex items-center justify-center gap-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">{isGu ? 'રદ કરો' : 'Reset'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={dirtyRows.length === 0 || isSaving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg sm:rounded-xl bg-blue-600 hover:bg-blue-700 px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-sm font-black text-white shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all whitespace-nowrap"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
                <span className="sm:hidden">
                  {isGu ? `સાચવો (${dirtyRows.length})` : `Save (${dirtyRows.length})`}
                </span>
                <span className="hidden sm:inline">
                  {isGu
                    ? `બધા સાચવો (${dirtyRows.length})`
                    : `Save Changes (${dirtyRows.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Category-Wise Multi-Column Fast Price Grid */}
      {groupedByCategory.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-slate-400 text-sm font-medium shadow-2xs">
          {isGu ? 'કોઈ પ્રોડક્ટ મળ્યો નથી.' : 'No matching products found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 grid-flow-dense gap-3 items-start">
          {groupedByCategory.map((group) => {
            const count = group.productGroups.length;
            const sectionSpanClass =
              count === 1 ? 'col-span-1' : 'lg:col-span-2';
            const innerGridClass =
              count === 1
                ? 'grid-cols-1'
                : count === 2
                  ? 'grid-cols-1 lg:grid-cols-2'
                  : 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3';

            return (
            <section
              key={group.category}
              className={`${sectionSpanClass} rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden shadow-2xs`}
            >
              {/* Category Group Header */}
              <div className="bg-blue-950/90 text-white px-3.5 py-2 flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-black tracking-wide uppercase truncate">
                  {group.category}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] sm:text-xs font-bold text-blue-100 shrink-0">
                  {count}{' '}
                  {isGu ? 'પ્રોડક્ટ' : count === 1 ? 'Product' : 'Products'}
                </span>
              </div>

              {/* Dynamic 1–3 Column Product Grid inside Category */}
              <div className={`p-2 sm:p-2.5 grid gap-2 sm:gap-2.5 ${innerGridClass}`}>
                {group.productGroups.map((prodGroup, prodIdx) => {
                  const prodNum = prodIdx + 1;
                  const isDarkGroup = prodIdx % 2 === 1;
                  const baseBg = isDarkGroup
                    ? 'bg-slate-100/95 border-slate-300'
                    : 'bg-white border-slate-200';
                  const firstRow = prodGroup.rows[0];
                  const hasVariants = prodGroup.rows.some((r) => r.variantLabel !== null);
                  const prodTitle = isGu && firstRow.nameGu ? firstRow.nameGu : firstRow.name;

                  return (
                    <div
                      key={prodGroup.productId}
                      className={`rounded-xl border overflow-hidden shadow-2xs ${baseBg}`}
                    >
                      {/* Product Header (when product has variants) */}
                      {hasVariants && (
                        <div className="px-2.5 py-1.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
                          <div className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug">
                            <span className="font-mono text-slate-500 mr-1.5">{prodNum}.</span>
                            <span>{prodTitle}</span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-400 shrink-0">
                            {prodGroup.rows.length} {isGu ? 'વેરિઅન્ટ' : 'vars'}
                          </span>
                        </div>
                      )}

                      <div className="divide-y divide-slate-200/70">
                        {prodGroup.rows.map((r, vIdx) => {
                          const e = edits[r.rowKey];
                          const curCostStr = e?.cost !== undefined ? e.cost : r.origCost;
                          const curSellStr = e?.sell !== undefined ? e.sell : r.origSell;
                          const isDirty =
                            curCostStr.trim() !== r.origCost || curSellStr.trim() !== r.origSell;

                          const costNum = parseNullableNum(curCostStr);
                          const sellNum = parseNullableNum(curSellStr);
                          const margin =
                            costNum !== null && sellNum !== null ? sellNum - costNum : null;

                          return (
                            <div
                              key={r.rowKey}
                              className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                                isDirty ? 'bg-amber-50 border-l-4 border-l-amber-500' : ''
                              }`}
                            >
                              {/* Left: Numbered Product or Variant + Details */}
                              <div className="min-w-0 flex-1">
                                {hasVariants ? (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[11px] font-mono font-extrabold text-slate-500 shrink-0">
                                      {prodNum}.{vIdx + 1}
                                    </span>
                                    <span className="text-xs sm:text-sm font-bold text-blue-800">
                                      {r.variantLabel}
                                    </span>
                                    {r.pcsTag && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-700 whitespace-nowrap">
                                        {r.pcsTag}
                                      </span>
                                    )}
                                    {r.mrpLabel && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-[10px] font-bold text-purple-700 whitespace-nowrap">
                                        {isGu ? `MRP/નંગ ${r.mrpLabel}` : `MRP/Pc ${r.mrpLabel}`}
                                      </span>
                                    )}
                                    {!r.isActive && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-200 text-[9px] font-bold text-slate-600">
                                        {isGu ? 'નિષ્ક્રિય' : 'Inactive'}
                                      </span>
                                    )}
                                    {isDirty && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">
                                        <Check className="w-2.5 h-2.5" />
                                        {isGu ? 'બદલેલ' : 'Edited'}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono text-slate-500">{prodNum}.</span>
                                    <span>{prodTitle}</span>
                                    {!r.isActive && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-200 text-[9px] font-bold text-slate-600">
                                        {isGu ? 'નિષ્ક્રિય' : 'Inactive'}
                                      </span>
                                    )}
                                    {isDirty && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">
                                        <Check className="w-2.5 h-2.5" />
                                        {isGu ? 'બદલેલ' : 'Edited'}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Right: Optional Cost, Sell Price, Optional Profit */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                {showCostCol && (
                                  <div className="flex flex-col items-end">
                                    <span className="text-[9px] font-bold uppercase text-slate-400 leading-none mb-0.5">
                                      {isGu ? 'ખરીદ' : 'Cost'}
                                    </span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={curCostStr}
                                      onChange={(ev) => handleFieldChange(r.rowKey, 'cost', ev.target.value)}
                                      placeholder="—"
                                      className={`w-16 sm:w-18 text-right font-mono font-bold rounded-lg border px-1.5 py-1 text-xs focus:outline-none focus:border-blue-500 ${
                                        e?.cost !== undefined && e.cost.trim() !== r.origCost
                                          ? 'border-amber-400 bg-white text-slate-900'
                                          : 'border-slate-300 bg-white text-slate-800'
                                      }`}
                                    />
                                  </div>
                                )}

                                <div className="flex flex-col items-end">
                                  {showCostCol && (
                                    <span className="text-[9px] font-bold uppercase text-slate-400 leading-none mb-0.5">
                                      {isGu ? 'વેચાણ' : 'Sell'}
                                    </span>
                                  )}
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={curSellStr}
                                    onChange={(ev) => handleFieldChange(r.rowKey, 'sell', ev.target.value)}
                                    placeholder="—"
                                    className={`w-16 sm:w-20 text-right font-mono font-bold rounded-lg border px-1.5 py-1 text-xs sm:text-sm focus:outline-none focus:border-blue-500 ${
                                      e?.sell !== undefined && e.sell.trim() !== r.origSell
                                        ? 'border-amber-400 bg-white text-slate-900'
                                        : 'border-slate-300 bg-white text-slate-900'
                                    }`}
                                  />
                                </div>

                                {showProfitCol && (
                                  <div className="w-14 text-right font-mono font-bold text-[10.5px] shrink-0">
                                    {margin === null ? (
                                      <span className="text-slate-300">—</span>
                                    ) : (
                                      <span className={margin >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                                        {margin >= 0 ? '+' : ''}₹{margin.toLocaleString('en-IN')}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
      )}

      {/* Saving / Loading Modal */}
      {isSaving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl flex flex-col items-center text-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {isGu ? 'ભાવ અપડેટ થઈ રહ્યા છે...' : 'Updating Prices & Costing...'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {isGu
                  ? 'કૃપા કરીને રાહ જુઓ, ફેરફારો સાચવવામાં આવી રહ્યા છે.'
                  : 'Please wait while your changes are saved.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
