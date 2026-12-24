'use client';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Info } from 'lucide-react';
import ProductCard from '@/components/public/ProductCard';
import ProductFilters from '@/components/public/ProductFilters';
import ProductsHeading from '@/components/public/ProductsHeading';
import NoProducts from '@/components/public/NoProducts';
import MobileBottomNav from '@/components/public/MobileBottomNav';
import OrderBillPanel from '@/components/public/OrderBillPanel';
import FloatingBillBar from '@/components/common/FloatingBillBar';
import { useLanguage } from '@/components/LanguageProvider';
import { useCart } from '@/context/CartContext';
import { filterAndSortProducts } from '@/lib/productFiltering';
import { useGridColumns } from '@/components/common/useGridColumns';
import { computeRowCardLayout } from '@/lib/variantDisplay';

interface ProductItem {
  id: string;
  name: string;
  nameGu?: string | null;
  category: string | null;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  imagePublicId: string | null;
  variants: any;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface PublicCatalogClientProps {
  categories: string[];
  categoryGuMap?: Record<string, string>;
  filterGroupMap?: Record<string, string>;
  filterGroupGuMap?: Record<string, string>;
  allProducts: ProductItem[];
  isLoggedIn?: boolean;
  isFullCatalogPage?: boolean;
}

export function scrollToStickyBar(behavior: ScrollBehavior = 'smooth') {
  if (typeof window === 'undefined') return;
  setTimeout(() => {
    const stickySection = document.getElementById('search-catalog-section');
    if (!stickySection) return;

    const rect = stickySection.getBoundingClientRect();
    const headerHeight = window.innerWidth >= 768 ? 64 : 56;
    const targetY = rect.top + (window.pageYOffset || document.documentElement.scrollTop) - headerHeight;

    window.scrollTo({
      top: Math.max(0, targetY),
      behavior,
    });
  }, 60);
}

function CatalogContent({
  categories,
  categoryGuMap = {},
  filterGroupMap = {},
  filterGroupGuMap = {},
  allProducts,
  isLoggedIn = false,
  isFullCatalogPage = true,
}: PublicCatalogClientProps) {
  const { lang } = useLanguage();
  const { totalItems, totalAmount, isCartOpen, setIsCartOpen } = useCart();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Read initial filter values from URL query string
  const initialCategory = searchParams.get('category') || '';
  const initialSearch = searchParams.get('search') === 'focus' ? '' : (searchParams.get('search') || '');

  const [activeCategory, setActiveCategory] = useState<string>(initialCategory);
  const [activeSearch, setActiveSearch] = useState<string>(initialSearch);

  const categoryOrderMap = useMemo(() => {
    return new Map(categories.map((cat, idx) => [cat, idx]));
  }, [categories]);

  // Synchronize state if URL changes externally
  useEffect(() => {
    const urlCat = searchParams.get('category') || '';
    const rawSearch = searchParams.get('search') || '';
    const urlSearch = rawSearch === 'focus' ? '' : rawSearch;

    if (urlCat !== activeCategory) {
      setActiveCategory(urlCat);
    }
    if (urlSearch !== activeSearch) {
      setActiveSearch(urlSearch);
    }
  }, [searchParams]);

  // If URL has search=focus, automatically focus mobile search input
  useEffect(() => {
    if (searchParams.get('search') === 'focus') {
      setTimeout(() => {
        const input = (document.getElementById('mobile-search-input') || document.querySelector('input[name="search"]')) as HTMLInputElement | null;
        if (input) {
          input.focus();
          input.classList.add('ring-4', 'ring-blue-500/30');
          setTimeout(() => input.classList.remove('ring-4', 'ring-blue-500/30'), 1500);
        }
      }, 200);
    }
  }, [searchParams]);



  // On initial mount: scroll directly to sticky bar if filtering query exists
  const hasMountedRef = useRef(false);
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (initialCategory || initialSearch) {
        scrollToStickyBar('smooth');
      }
    }
  }, [initialCategory, initialSearch]);

  // Instantaneous 0ms Client-Side Filtering
  const filteredProducts = useMemo(() => {
    return filterAndSortProducts(allProducts, {
      search: activeSearch,
      category: activeCategory,
      categoryOrderMap,
      filterGroupMap,
    });
  }, [allProducts, activeSearch, activeCategory, categoryOrderMap, filterGroupMap]);

  const { gridRef, cols: gridCols } = useGridColumns(2);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const rowLayoutMap = useMemo(
    () => computeRowCardLayout(filteredProducts, gridCols, false, lang),
    [filteredProducts, gridCols, lang]
  );

  // Update browser URL shallowly without triggering server re-renders
  const updateUrl = (cat: string, search: string) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (cat) params.set('category', cat);
    if (search) params.set('search', search);

    const queryString = params.toString();
    const newUrl = queryString ? `${window.location.pathname}?${queryString}` : window.location.pathname;
    window.history.pushState(null, '', newUrl);
  };

  // Handlers for interactive pills & search
  const handleCategoryChange = (newCat: string) => {
    setActiveCategory(newCat);
    setActiveSearch('');
    updateUrl(newCat, '');
    scrollToStickyBar('smooth');
  };

  const handleSearchChange = (newSearch: string) => {
    setActiveSearch(newSearch);
    setActiveCategory('');
    updateUrl('', newSearch);
    scrollToStickyBar('smooth');
  };

  const handleResetFilters = () => {
    setActiveCategory('');
    setActiveSearch('');
    updateUrl('', '');
    scrollToStickyBar('smooth');
  };

  return (
    <div
      id="search-catalog-section"
      className="w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 md:px-8 lg:px-11 xl:px-12 2xl:px-14 pb-24 lg:pb-12"
    >
      {/* DESKTOP 2-COLUMN SPLIT:
          Left = Sticky Search & Category Filters + Products Catalog
          Right = Independent Fixed-Height Sticky Estimated Bill Column starting right under Header */}
      <div className="flex flex-col lg:flex-row items-start gap-3.5 xl:gap-4.5">
        {/* LEFT COLUMN: Search/Filters + Notice + Product Heading + Grid */}
        <div className="flex-1 w-full min-w-0">
          {/* 3 & 4. Search, PDF & Category Filter Bar (docked flush below header: top-14 mobile / top-16 desktop) */}
          <div className="sticky top-[3.5rem] md:top-[4.4rem] z-30 bg-white pt-1.5 pb-2 -mx-2.5 px-2.5 sm:-mx-4 sm:px-4 md:-mx-8 md:px-8 lg:mx-0 lg:px-0 transition-all">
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
            />
          </div>

          <main id="products" className="pt-2 sm:pt-2.5">
            {/* Compact Shop Pickup Notice */}
            <div className="mb-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-900 flex items-center gap-1.5 text-[10px] sm:text-xs leading-snug shadow-2xs">
              <Info className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="font-semibold break-words">
                {lang === 'gu'
                  ? 'નાના ઓર્ડર માટે હોમ ડિલિવરી ઉપલબ્ધ નથી. મોટા ઓર્ડર માટે કૃપા કરીને માલિકનો સંપર્ક કરો.'
                  : 'Home delivery is not available for small orders. For large orders, please contact the owner.'}
              </span>
            </div>

            {/* Product Heading & Product Count */}
            <ProductsHeading count={filteredProducts.length} />

            {filteredProducts.length === 0 ? (
              <NoProducts />
            ) : (
              <div
                ref={gridRef}
                className="grid grid-cols-2 gap-2 sm:gap-2.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-5"
              >
                {filteredProducts.map((product, idx) => {
                  const layout = rowLayoutMap[product.id];
                  const safeCols = Math.max(1, gridCols);
                  const rowKey = `${safeCols}:${Math.floor(idx / safeCols)}`;
                  return (
                    <div key={product.id} className="h-full">
                      <ProductCard
                        product={product as any}
                        categoryGuMap={categoryGuMap}
                        maxVisibleVariants={layout?.maxVisibleVariants}
                        reserveTwoLineTitle={layout?.reserveTwoLineTitle}
                        isRowExpanded={Boolean(expandedRows[rowKey])}
                        onToggleRowVariants={() =>
                          setExpandedRows((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </div>

        {/* RIGHT COLUMN (Desktop >= lg): Full-Screen Sticky Order Estimation List (fills full vertical viewport down to bottom) */}
        <aside
          className="hidden lg:flex sticky top-[4.4rem] w-[300px] xl:w-[320px] 2xl:w-[340px] shrink-0 z-20 self-start flex-col desktop-sticky-bill-height"
          style={{
            height: 'calc((100vh - 4.5rem) / 0.9)',
            minHeight: 'calc((100vh - 4.5rem) / 0.9)',
            maxHeight: 'calc((100vh - 4.5rem) / 0.9)',
          }}
        >
          <OrderBillPanel
            catalogProducts={allProducts}
            maxHeightPx="100%"
          />
        </aside>
      </div>

      {/* Mobile Floating Requirement Estimate List Bar (< lg) */}
      {totalItems > 0 && (
        <FloatingBillBar
          title={lang === 'gu' ? 'અંદાજિત ઓર્ડર યાદી' : 'Order Estimate List'}
          subtitle={`${totalItems} ${lang === 'gu' ? 'આઇટમ' : 'items'} • ${lang === 'gu' ? 'આશરે' : 'Approx.'} ₹${totalAmount.toLocaleString('en-IN')}`}
          actionLabel={lang === 'gu' ? 'યાદી જુઓ' : 'View List'}
          onClick={() => setIsCartOpen(true)}
          positionClassName="bottom-[calc(5.0rem+env(safe-area-inset-bottom,0px))] left-2.5 right-2.5"
        />
      )}

      {/* Mobile Modal Drawer for Live Order Bill (Lifted comfortably above bottom nav so all buttons stay clearly visible) */}
      {isCartOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center px-2.5 pt-4 pb-16 sm:p-4 animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setIsCartOpen(false)}
          />
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden z-10 max-h-[84dvh] flex flex-col animate-in zoom-in-95 duration-200">
            <OrderBillPanel
              catalogProducts={allProducts}
              isModal={true}
              onClose={() => setIsCartOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar (Mobile Only: md:hidden) */}
      <MobileBottomNav
        categories={categories}
        categoryGuMap={categoryGuMap}
        activeCategory={activeCategory}
        onSelectCategory={handleCategoryChange}
        isLoggedIn={isLoggedIn}
      />
    </div>
  );
}

export default function PublicCatalogClient(props: PublicCatalogClientProps) {
  return (
    <Suspense fallback={<CatalogLoadingSkeleton />}>
      <CatalogContent {...props} />
    </Suspense>
  );
}

function CatalogLoadingSkeleton() {
  return (
    <div className="w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 md:px-8 lg:px-11 xl:px-12 2xl:px-14 py-4 animate-pulse">
      <div className="h-10 w-full bg-slate-50/80 rounded-xl border border-slate-200/60 animate-pulse mb-4" />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="h-72 bg-slate-100 rounded-2xl animate-pulse" />
        ))}
      </div>
    </div>
  );
}
