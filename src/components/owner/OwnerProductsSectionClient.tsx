'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { PackagePlus, Loader2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import ProductFilters, { DEFAULT_OWNER_MASTER_FILTERS, type OwnerMasterFilters } from '@/components/public/ProductFilters';
import OwnerProductGrid from '@/components/owner/OwnerProductGrid';
import ReorderCategoryButton from '@/components/owner/ReorderCategoryButton';
import CategoryActionBanner from '@/components/owner/CategoryActionBanner';
import { filterAndSortProducts } from '@/lib/productFiltering';

interface OwnerProductsSectionClientProps {
  initialProducts: any[];
  categories: string[];
  categoryGuMap?: Record<string, string>;
  filterGroupMap?: Record<string, string>;
  filterGroupGuMap?: Record<string, string>;
}

export default function OwnerProductsSectionClient({
  initialProducts,
  categories,
  categoryGuMap = {},
  filterGroupMap = {},
  filterGroupGuMap = {},
}: OwnerProductsSectionClientProps) {
  const searchParams = useSearchParams();

  // Read initial query params from URL
  const initialCategory = searchParams.get('category') || '';
  const initialSearch = searchParams.get('search') || '';

  const [activeCategory, setActiveCategory] = useState<string>(initialCategory);
  const [activeSearch, setActiveSearch] = useState<string>(initialSearch);
  const [masterFilters, setMasterFilters] = useState<OwnerMasterFilters>(DEFAULT_OWNER_MASTER_FILTERS);
  const [isNavigatingToNew, setIsNavigatingToNew] = useState(false);

  const categoryOrderMap = useMemo(() => {
    return new Map(categories.map((cat, idx) => [cat, idx]));
  }, [categories]);

  // Keep browser URL cleanly in sync
  const updateUrl = (cat: string, search: string) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (cat) params.set('category', cat);
    if (search) params.set('search', search);

    const qs = params.toString();
    const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', newUrl);
  };

  // Instantaneous 0ms Client-Side Filtering
  const filteredProducts = useMemo(() => {
    const effectiveStatus =
      activeCategory === '__INACTIVE__' ? 'INACTIVE' : masterFilters.status;
    const minP = masterFilters.minPrice.trim() ? Number(masterFilters.minPrice) : null;
    const maxP = masterFilters.maxPrice.trim() ? Number(masterFilters.maxPrice) : null;

    return filterAndSortProducts(initialProducts, {
      search: activeSearch,
      category: activeCategory === '__INACTIVE__' ? '' : activeCategory,
      categoryOrderMap,
      filterGroupMap,
      status: effectiveStatus,
      minPrice: minP !== null && !isNaN(minP) ? minP : null,
      maxPrice: maxP !== null && !isNaN(maxP) ? maxP : null,
      missingImage: masterFilters.missingImage,
      missingVariants: masterFilters.missingVariants,
      missingGujaratiName: masterFilters.missingGujaratiName,
      missingPrice: masterFilters.missingPrice,
      sortBy: masterFilters.sortBy,
    });
  }, [initialProducts, activeSearch, activeCategory, categoryOrderMap, filterGroupMap, masterFilters]);

  const categoryProducts =
    activeCategory && activeCategory !== '__INACTIVE__'
      ? initialProducts.filter(
          (p) => p.category === activeCategory || (p.category && filterGroupMap[p.category] === activeCategory)
        )
      : [];

  const handleCategoryChange = (newCat: string) => {
    setActiveCategory(newCat);
    setActiveSearch('');
    updateUrl(newCat, '');
  };

  const handleSearchChange = (newSearch: string) => {
    setActiveSearch(newSearch);
    updateUrl(activeCategory, newSearch);
  };

  const handleResetFilters = () => {
    setActiveCategory('');
    setActiveSearch('');
    setMasterFilters(DEFAULT_OWNER_MASTER_FILTERS);
    updateUrl('', '');
  };

  return (
    <section id="search-catalog-section" className="space-y-3 lg:space-y-4">
      {/* Sticky Search & Filter Bar */}
      <div className="sticky top-14 lg:top-16 z-30 bg-slate-50 pt-1 pb-1.5 -mx-3 px-3 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6 transition-all">
        <ProductFilters
          categories={categories}
          categoryGuMap={categoryGuMap}
          filterGroupMap={filterGroupMap}
          filterGroupGuMap={filterGroupGuMap}
          activeCategory={activeCategory}
          activeSearch={activeSearch}
          onCategoryChange={handleCategoryChange}
          onSearchChange={handleSearchChange}
          onResetFilters={handleResetFilters}
          isOwner={true}
          masterFilters={masterFilters}
          onMasterFiltersChange={setMasterFilters}
        />
      </div>

      {/* Desktop Heading + Items Count Badge + Action Buttons (>= lg) */}
      <div
        id="owner-products-heading"
        className="hidden lg:flex lg:items-center lg:justify-between gap-4 pb-2.5 pt-1 border-b border-slate-200 scroll-mt-56"
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold text-slate-600 bg-white px-2.5 py-0.5 rounded-lg text-xs border border-slate-200 shadow-2xs shrink-0">
            {filteredProducts.length} Items
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ReorderCategoryButton
            categories={categories}
            categoryGuMap={categoryGuMap}
            defaultOpen={searchParams.get('addCategory') === '1'}
          />
          <Link
            href="/owner/bulk-update-costing"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-all shadow-2xs"
          >
            Bulk & Costing Prices
          </Link>
          <Link
            href="/owner/products/new"
            onClick={() => setIsNavigatingToNew(true)}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-all shadow-sm"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Add Product
          </Link>
        </div>
      </div>

      {/* Mobile-Only Sleek Compact Toolbar (< lg) */}
      <div className="flex lg:hidden flex-col gap-2 pb-2 pt-0.5 border-b border-slate-200 scroll-mt-56">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900">Products</h2>
            <span className="font-extrabold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg text-xs border border-blue-200 shadow-2xs">
              {filteredProducts.length} Items
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <ReorderCategoryButton
            categories={categories}
            categoryGuMap={categoryGuMap}
            className="w-full flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 active:scale-95 transition-all shadow-2xs cursor-pointer truncate"
          />
          <Link
            href="/owner/bulk-update-costing"
            className="w-full flex items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2 py-2 text-[11px] font-bold text-blue-700 hover:bg-blue-100 active:scale-95 transition-all shadow-2xs truncate"
          >
            <span>Bulk & Costing</span>
          </Link>
          <Link
            href="/owner/products/new"
            onClick={() => setIsNavigatingToNew(true)}
            className="w-full flex items-center justify-center gap-1 rounded-xl bg-blue-700 px-2 py-2 text-[11px] font-bold text-white hover:bg-blue-800 active:scale-95 transition-all shadow-2xs truncate"
          >
            <PackagePlus className="h-3.5 w-3.5 shrink-0" />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      {/* Category Deactivation / Reactivation Banner */}
      {activeCategory && activeCategory !== '__INACTIVE__' && (
        <CategoryActionBanner
          categoryName={activeCategory}
          categoryGuMap={categoryGuMap}
          totalProducts={categoryProducts.length}
          activeProducts={categoryProducts.filter((p) => p.isActive).length}
        />
      )}

      <div id="products">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 py-16 bg-white text-center px-4">
            <p className="text-base sm:text-xl font-semibold text-slate-700">No products found</p>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500">
              {activeSearch
                ? 'No products matched your search. Try clearing the search box.'
                : 'Click "Add Product" to create one in this category.'}
            </p>
          </div>
        ) : (
          <OwnerProductGrid products={filteredProducts as any} categoryGuMap={categoryGuMap} />
        )}
      </div>

      {isNavigatingToNew && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/30 backdrop-blur-[1px] animate-in fade-in duration-150">
          <div className="w-56 bg-white/95 rounded-2xl shadow-2xl border border-slate-200/80 p-4 flex flex-col items-center justify-center gap-2.5 animate-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            </div>
            <div className="text-center px-1">
              <p className="text-xs font-black text-slate-900">Opening Add Product</p>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium">Please wait a moment...</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
