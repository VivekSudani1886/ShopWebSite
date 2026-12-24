'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useTransition, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Loader2,
  Grid,
  X,
  Check,
  Download,
  RotateCcw,
  ChevronRight,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getCategoryName } from '@/lib/catalogTranslations';
import { getAllCatalogProducts, getAllOwnerCatalogProducts, refreshOwnerCatalogAction, refreshPublicCatalogAction } from '@/lib/catalogActions';
import { directDownloadCatalog } from '@/lib/printCatalog';

export interface OwnerMasterFilters {
  status: 'ALL' | 'ACTIVE' | 'INACTIVE';
  missingImage: boolean;
  missingVariants: boolean;
  missingGujaratiName: boolean;
  missingPrice: boolean;
  minPrice: string;
  maxPrice: string;
  sortBy: 'default' | 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'newest';
}

export const DEFAULT_OWNER_MASTER_FILTERS: OwnerMasterFilters = {
  status: 'ALL',
  missingImage: false,
  missingVariants: false,
  missingGujaratiName: false,
  missingPrice: false,
  minPrice: '',
  maxPrice: '',
  sortBy: 'default',
};

interface ProductFiltersProps {
  categories: string[];
  categoryGuMap?: Record<string, string>;
  filterGroupMap?: Record<string, string>;
  filterGroupGuMap?: Record<string, string>;
  activeCategory?: string;
  activeSearch?: string;
  onCategoryChange?: (category: string) => void;
  onSearchChange?: (search: string) => void;
  onResetFilters?: () => void;
  isOwner?: boolean;
  masterFilters?: OwnerMasterFilters;
  onMasterFiltersChange?: (filters: OwnerMasterFilters) => void;
}

export default function ProductFilters({
  categories,
  categoryGuMap,
  filterGroupMap,
  filterGroupGuMap,
  activeCategory: propActiveCategory,
  activeSearch: propActiveSearch,
  onCategoryChange,
  onSearchChange,
  onResetFilters,
  isOwner,
  masterFilters,
  onMasterFiltersChange,
}: ProductFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const isControlled = Boolean(onCategoryChange);
  const effectiveIsOwner = Boolean(isOwner || pathname.startsWith('/owner'));

  // Build deduplicated Filter Pill list (collapsing grouped categories into one pill while preserving order)
  const pillItems = (() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; labelEn: string; labelGu: string }> = [];
    for (const cat of categories) {
      const groupName = filterGroupMap?.[cat]?.trim();
      const key = groupName || cat;
      if (seen.has(key)) continue;
      seen.add(key);
      const labelGu = groupName
        ? (filterGroupGuMap?.[groupName] || groupName)
        : getCategoryName(cat, 'gu', categoryGuMap);
      list.push({
        key,
        labelEn: key,
        labelGu,
      });
    }
    return list;
  })();

  // Active query parameters (use props if controlled, else URL params)
  const currentSearch = isControlled ? (propActiveSearch ?? '') : (searchParams.get('search') || '');
  const currentCategory = isControlled ? (propActiveCategory ?? '') : (searchParams.get('category') || '');

  const [pendingCategory, setPendingCategory] = useState<string | null>(null);
  const [searchValue, setSearchValue] = useState(currentSearch);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMasterFilterOpen, setIsMasterFilterOpen] = useState(false);
  const [draftMaster, setDraftMaster] = useState<OwnerMasterFilters>(
    masterFilters || DEFAULT_OWNER_MASTER_FILTERS
  );
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState(false);

  const handleRefreshCatalog = async () => {
    if (isRefreshingCatalog) return;
    setIsRefreshingCatalog(true);
    try {
      if (effectiveIsOwner) {
        await refreshOwnerCatalogAction();
      } else {
        await refreshPublicCatalogAction();
      }
      router.refresh();
      toast.success(
        lang === 'gu'
          ? 'કેટલોગ, કેટેગરી, વેરિઅન્ટ અને ભાવ રિફ્રેશ થઈ ગયા!'
          : 'Catalog, categories, variants & prices refreshed!'
      );
    } catch {
      toast.error(lang === 'gu' ? 'રિફ્રેશ કરવામાં ભૂલ આવી.' : 'Failed to refresh catalog.');
    } finally {
      setIsRefreshingCatalog(false);
    }
  };

  const activeMasterCount = masterFilters
    ? (masterFilters.status !== 'ALL' ? 1 : 0) +
      (masterFilters.missingImage ? 1 : 0) +
      (masterFilters.missingVariants ? 1 : 0) +
      (masterFilters.missingGujaratiName ? 1 : 0) +
      (masterFilters.missingPrice ? 1 : 0) +
      (masterFilters.minPrice.trim() || masterFilters.maxPrice.trim() ? 1 : 0) +
      (masterFilters.sortBy !== 'default' ? 1 : 0)
    : 0;
  const [mounted, setMounted] = useState(false);

  const { lang, t } = useLanguage();
  const shop = useShopSettings();

  const containerRef = useRef<HTMLDivElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isFirstRender = useRef(true);
  const [inputWidth, setInputWidth] = useState<number>(0);

  useEffect(() => {
    const el = searchInputRef.current;
    if (!el) return;
    setInputWidth(el.clientWidth);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          setInputWidth(entry.contentRect.width);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  // Short placeholder on narrow/mobile screens so it never clips; full placeholder on web/desktop
  const isNarrowInput = inputWidth > 0 && inputWidth < 260;
  const responsivePlaceholder = isNarrowInput
    ? lang === 'gu'
      ? 'વસ્તુ શોધો'
      : 'Search product'
    : lang === 'gu'
      ? 'નામ, હોલસેલ ભાવ દ્વારા શોધો...'
      : 'Search by name, price...';

  const hasAnyFilterActive = Boolean(currentSearch || currentCategory);

  const handleDirectDownload = async () => {
    if (isGeneratingPdf) return;
    try {
      setIsGeneratingPdf(true);
      toast.loading(lang === 'gu' ? 'કેટલોગ PDF તૈયાર થઈ રહ્યું છે...' : 'Preparing catalog PDF...', {
        id: 'catalog-download',
      });
      const data = effectiveIsOwner
        ? await getAllOwnerCatalogProducts()
        : await getAllCatalogProducts();
      directDownloadCatalog(data, lang === 'gu' ? 'gu' : 'en', shop);
      toast.success(lang === 'gu' ? 'કેટલોગ PDF ડાઉનલોડ થઈ ગયું!' : 'Catalog PDF downloaded successfully!', {
        id: 'catalog-download',
      });
    } catch (err) {
      console.error('Failed to generate catalog PDF:', err);
      toast.error(lang === 'gu' ? 'કેટલોગ PDF ડાઉનલોડ કરવામાં ભૂલ આવી.' : 'Failed to generate catalog PDF', {
        id: 'catalog-download',
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const dismissKeyboard = () => {
    if (searchInputRef.current) {
      searchInputRef.current.blur();
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const scrollCatalogToView = (forcedCat?: string, forcedSearch?: string) => {
    setTimeout(() => {
      const isOwner = pathname.startsWith('/owner');
      if (isOwner) {
        const cat = forcedCat !== undefined ? forcedCat : (searchParams.get('category') || '');
        const searchQ =
          forcedSearch !== undefined
            ? forcedSearch
            : (searchParams.get('search') || searchValue.trim());

        if (!cat && !searchQ) {
          // Resetting to "All Products": scroll smoothly to top to show dashboard overview + filters
          window.scrollTo({
            top: 0,
            behavior: 'smooth',
          });
          return;
        }

        // Scroll window cleanly so #search-catalog-section docks right below the visible sticky header
        const stickyFilterBar = document.getElementById('search-catalog-section');
        if (stickyFilterBar) {
          const visibleHeader = Array.from(document.querySelectorAll('header')).find(
            (h) => h.offsetHeight > 0
          ) as HTMLElement | undefined;
          const headerHeight =
            visibleHeader?.offsetHeight || (window.innerWidth >= 1024 ? 64 : 56);
          const elemRect = stickyFilterBar.getBoundingClientRect();
          const targetY =
            elemRect.top + (window.pageYOffset || document.documentElement.scrollTop) - headerHeight;
          window.scrollTo({
            top: Math.max(0, targetY),
            behavior: 'smooth',
          });
        }
        return;
      }

      // Public Site: Directly scroll so the sticky search bar and pills are docked flush below header!
      const stickySection = document.getElementById('search-catalog-section');
      if (stickySection) {
        const headerHeight = window.innerWidth >= 768 ? 64 : 56;
        const rect = stickySection.getBoundingClientRect();
        const targetScrollY =
          rect.top + (window.pageYOffset || document.documentElement.scrollTop) - headerHeight;
        window.scrollTo({
          top: Math.max(0, targetScrollY),
          behavior: 'smooth',
        });
      }
    }, 50);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync internal searchValue if controlled prop changes
  useEffect(() => {
    if (isControlled && propActiveSearch !== undefined) {
      setSearchValue(propActiveSearch);
    }
  }, [isControlled, propActiveSearch]);

  // Live debounced search: filter instantly as user types
  useEffect(() => {
    if (!isControlled || !onSearchChange) return;
    const timer = setTimeout(() => {
      const trimmed = searchValue.trim();
      if (trimmed !== (propActiveSearch ?? '')) {
        onSearchChange(trimmed);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchValue, isControlled, onSearchChange, propActiveSearch]);

  // Controlled mode: keep category loading/modal active until propActiveCategory updates and paints
  useEffect(() => {
    if (!isControlled || pendingCategory === null) return;
    if (propActiveCategory === pendingCategory) {
      const raf = requestAnimationFrame(() => {
        setIsModalOpen(false);
        setPendingCategory(null);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isControlled, propActiveCategory, pendingCategory]);

  // Non-controlled (owner dashboard) query param listener
  const prevSearchRef = useRef<string | null>(searchParams.get('search'));
  const prevCategoryRef = useRef<string | null>(searchParams.get('category'));

  useEffect(() => {
    if (isControlled) return;

    const s = searchParams.get('search');
    const c = searchParams.get('category');

    setSearchValue(s || '');
    setIsModalOpen(false);
    setPendingCategory(null);

    const hasParamChanged =
      prevSearchRef.current !== s ||
      prevCategoryRef.current !== c;

    prevSearchRef.current = s;
    prevCategoryRef.current = c;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (s || c) {
        scrollCatalogToView(c || '', s || '');
      }
      return;
    }

    if (hasParamChanged) {
      scrollCatalogToView(c || '', s || '');
    }
  }, [searchParams, isControlled]);

  const updateQueryParams = (updates: Record<string, string | null>) => {
    dismissKeyboard();

    const params = new URLSearchParams(searchParams.toString());

    Object.entries(updates).forEach(([key, val]) => {
      if (!val) {
        params.delete(key);
      } else {
        params.set(key, val);
      }
    });

    const nextCat = params.get('category') || '';
    const nextSearch = params.get('search') || '';
    const q = params.toString();
    startTransition(() => {
      router.push(q ? `${pathname}?${q}` : pathname, { scroll: false });
      router.refresh();
    });
    scrollCatalogToView(nextCat, nextSearch);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    dismissKeyboard();
    const query = searchValue.trim();

    if (isControlled && onSearchChange) {
      onSearchChange(query);
      return;
    }

    if (query) {
      updateQueryParams({ search: query, category: null });
    } else {
      updateQueryParams({ search: null });
    }
  };

  const handleCategorySelect = (category: string) => {
    // If clicking the already selected category with no search, simply close modal
    if (category === currentCategory && !currentSearch && pendingCategory === null) {
      setIsModalOpen(false);
      return;
    }

    setPendingCategory(category);
    dismissKeyboard();
    scrollCatalogToView(category, '');

    if (isControlled && onCategoryChange) {
      setSearchValue('');
      onCategoryChange(category);
      return;
    }

    setSearchValue('');
    updateQueryParams({ category: category || null, search: null });
    // Keep pendingCategory & modal open until searchParams updates after products are fetched!
  };

  const handleResetAllFilters = () => {
    setSearchValue('');
    dismissKeyboard();
    setIsModalOpen(false);

    if (isControlled && onResetFilters) {
      onResetFilters();
      return;
    }

    startTransition(() => {
      router.push(pathname, { scroll: false });
      router.refresh();
    });
    scrollCatalogToView('', '');
  };

  // Scroll active pill into view horizontally only (without causing unexpected vertical page jumps)
  useEffect(() => {
    const container = pillsRef.current;
    if (container) {
      const activeEl = container.querySelector('[data-active="true"]') as HTMLElement | null;
      if (activeEl) {
        const targetLeft =
          activeEl.offsetLeft - container.clientWidth / 2 + activeEl.offsetWidth / 2;
        container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
      }
    }
  }, [currentCategory, currentSearch]);

  return (
    <div ref={containerRef} className="bg-white/98 backdrop-blur-md rounded-2xl border border-slate-200 shadow-xs p-2.5 sm:p-3 space-y-2 font-sans relative">

      {/* Row 1: Streamlined Search Bar + Refresh Button + Download Catalog PDF */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0">
          <input
            id="mobile-search-input"
            ref={searchInputRef}
            type="text"
            name="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder={responsivePlaceholder}
            title={responsivePlaceholder}
            className="w-full h-10 sm:h-10.5 box-border rounded-xl border border-slate-300 pl-9 sm:pl-10 pr-8 text-sm sm:text-sm leading-normal text-slate-900 shadow-2xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30 transition-all bg-white font-medium placeholder:text-slate-500 placeholder:font-normal"
          />
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          {searchValue && (
            <button
              type="button"
              onClick={() => {
                setSearchValue('');
                if (isControlled && onSearchChange) {
                  onSearchChange('');
                } else {
                  updateQueryParams({ search: null });
                }
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-lg hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>

        {/* Refresh Catalog Button (Public & Owner - Right after Search Bar) */}
        <button
          type="button"
          disabled={isRefreshingCatalog}
          onClick={() => void handleRefreshCatalog()}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 h-10 sm:h-10.5 box-border rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 hover:border-emerald-300 text-emerald-700 text-xs sm:text-sm font-bold shadow-2xs transition-all cursor-pointer active:scale-95 disabled:opacity-60 whitespace-nowrap"
          title={lang === 'gu' ? 'કેટલોગ અને ભાવ રિફ્રેશ કરો' : 'Refresh catalog, categories & prices'}
          aria-label="Refresh Catalog"
        >
          <RefreshCw className={`h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 ${isRefreshingCatalog ? 'animate-spin text-emerald-700' : ''}`} />
          <span className="hidden md:inline">
            {isRefreshingCatalog ? (lang === 'gu' ? 'રિફ્રેશ...' : 'Refreshing...') : (lang === 'gu' ? 'રિફ્રેશ' : 'Refresh')}
          </span>
        </button>

        {/* Owner Master Filter Button (Right after Search Bar) */}
        {effectiveIsOwner && onMasterFiltersChange && (
          <button
            type="button"
            onClick={() => {
              dismissKeyboard();
              setDraftMaster(masterFilters || DEFAULT_OWNER_MASTER_FILTERS);
              setIsMasterFilterOpen(true);
            }}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 h-10 sm:h-10.5 box-border rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
              activeMasterCount > 0
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm hover:bg-indigo-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:border-slate-400 shadow-2xs'
            }`}
            title={lang === 'gu' ? 'માસ્ટર ફિલ્ટર' : 'Master Filter'}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="hidden sm:inline">{lang === 'gu' ? 'ફિલ્ટર' : 'Filter'}</span>
            {activeMasterCount > 0 && (
              <span className="inline-flex items-center justify-center h-4.5 min-w-4.5 px-1 rounded-md bg-white text-indigo-700 text-[10px] font-black leading-none">
                {activeMasterCount}
              </span>
            )}
          </button>
        )}

        {/* Download Catalog PDF Button */}
        <button
          type="button"
          disabled={isGeneratingPdf}
          onClick={handleDirectDownload}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 w-[116px] sm:w-auto px-2 sm:px-4 h-10 sm:h-10.5 box-border rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300 active:scale-95 text-blue-700 font-bold text-xs sm:text-sm shadow-2xs transition-all cursor-pointer disabled:opacity-75 whitespace-nowrap leading-normal"
          title={lang === 'gu' ? 'કેટલોગ ડાઉનલોડ કરો (PDF)' : 'Download Product Catalog (PDF)'}
        >
          <span className="flex items-center justify-center p-0.5 rounded-md bg-blue-100 shrink-0">
            {isGeneratingPdf ? (
              <Loader2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-blue-700 animate-spin" />
            ) : (
              <Download className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-blue-700" />
            )}
          </span>
          <span className="font-extrabold tracking-wide">
            {isGeneratingPdf
              ? (lang === 'gu' ? 'તૈયાર થાય છે...' : 'Preparing...')
              : (lang === 'gu' ? 'કેટલોગ PDF' : 'Catalog PDF')}
          </span>
        </button>
      </div>

      {/* Row 2: Sticky Categories Icon-Only Button on Left + Horizontally Scrollable Pills on Right (Mobile & Web) */}
      <div id="category-navigation-section" className="flex items-center gap-1.5 sm:gap-2 mt-1 sm:mt-1.5">
        {/* Pinned / Sticky Categories Icon Button on the Left (Just Icon, No Text) */}
        {categories.length > 0 && (
          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2 z-10">
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                dismissKeyboard();
                setIsModalOpen(true);
              }}
              className="shrink-0 flex items-center justify-center h-9 w-9 sm:h-9 sm:w-9 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-300 transition-all active:scale-95 cursor-pointer shadow-2xs"
              title={t('allCategories')}
              aria-label={t('allCategories')}
            >
              {isPending && pendingCategory !== null && pendingCategory !== '' ? (
                <Loader2 className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-blue-600 animate-spin shrink-0" />
              ) : (
                <Grid className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-blue-600 shrink-0" />
              )}
            </button>

            {/* Vertical separator */}
            <div className="h-4 w-px bg-slate-300/80 shrink-0" />
          </div>
        )}

        {/* Horizontally Scrollable Category Pills Container */}
        <div className="relative flex-1 min-w-0 flex items-center gap-1.5">
          <div
            ref={pillsRef}
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-1.5 no-scrollbar scroll-smooth w-full"
          >
            {/* Active Search Query Pill (if query is active) */}
            {currentSearch && (
              <button
                type="button"
                data-active="true"
                onClick={() => updateQueryParams({ search: null })}
                className="shrink-0 flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs sm:text-[13px] font-bold bg-blue-600 text-white shadow-2xs ring-1 ring-blue-500 active:scale-95 cursor-pointer transition-all leading-[1.45] whitespace-nowrap"
                title="Click to clear search"
              >
                <Search className="h-3 w-3 shrink-0" />
                <span className="whitespace-nowrap">&quot;{currentSearch}&quot;</span>
                <X className="h-3 w-3 ml-0.5 text-white/80 hover:text-white shrink-0" />
              </button>
            )}

            {/* All Products Pill */}
            {(() => {
              const isSelected = !currentSearch && currentCategory === '';
              const isLoadingThis = pendingCategory === '';

              return (
                <button
                  type="button"
                  data-active={isSelected || isLoadingThis}
                  onClick={() => handleCategorySelect('')}
                  disabled={pendingCategory !== null}
                  className={`shrink-0 flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-[13px] font-bold transition-all active:scale-95 cursor-pointer leading-[1.45] whitespace-nowrap ${
                    isLoadingThis
                      ? 'bg-blue-600 text-white shadow-md font-black ring-2 ring-blue-300 animate-pulse'
                      : isSelected
                      ? 'bg-blue-600 text-white shadow-2xs font-black ring-1 ring-blue-500'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 shadow-2xs'
                  }`}
                >
                  {isLoadingThis && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-white" />
                  )}
                  <span className="whitespace-nowrap">{t('all')}</span>
                </button>
              );
            })()}

            {/* Owner Only: Inactive Products Pill */}
            {effectiveIsOwner && (() => {
              const isSelected = !currentSearch && currentCategory === '__INACTIVE__';
              const isLoadingThis = pendingCategory === '__INACTIVE__';

              return (
                <button
                  type="button"
                  data-active={isSelected || isLoadingThis}
                  onClick={() => handleCategorySelect(currentCategory === '__INACTIVE__' ? '' : '__INACTIVE__')}
                  disabled={pendingCategory !== null}
                  className={`shrink-0 flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-[13px] font-bold transition-all active:scale-95 cursor-pointer leading-[1.45] whitespace-nowrap ${
                    isLoadingThis
                      ? 'bg-amber-600 text-white shadow-md font-black ring-2 ring-amber-300 animate-pulse'
                      : isSelected
                      ? 'bg-amber-600 text-white shadow-2xs font-black ring-1 ring-amber-500'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-300 shadow-2xs'
                  }`}
                >
                  {isLoadingThis && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-white" />
                  )}
                  <span>{lang === 'gu' ? 'નિષ્ક્રિય' : 'Inactive'}</span>
                </button>
              );
            })()}

            {/* Individual Category Pills */}
            {pillItems.map((pill) => {
              const label = lang === 'gu' ? pill.labelGu : pill.labelEn;
              const isSelected = !currentSearch && currentCategory === pill.key;
              const isLoadingThis = pendingCategory === pill.key;

              return (
                <button
                  key={pill.key}
                  type="button"
                  data-active={isSelected || isLoadingThis}
                  onClick={() => handleCategorySelect(pill.key)}
                  disabled={pendingCategory !== null}
                  className={`shrink-0 flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-[13px] font-bold transition-all active:scale-95 cursor-pointer leading-[1.45] whitespace-nowrap ${
                    isLoadingThis
                      ? 'bg-blue-600 text-white shadow-md font-black ring-2 ring-blue-300 animate-pulse'
                      : isSelected
                      ? 'bg-blue-600 text-white shadow-2xs font-black ring-1 ring-blue-500'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 shadow-2xs'
                  }`}
                >
                  {isLoadingThis && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-white" />
                  )}
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}

            {/* Clear All Filters Pill (appears if search or category is active) */}
            {hasAnyFilterActive && (
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="shrink-0 flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 transition-all active:scale-95 cursor-pointer shadow-2xs whitespace-nowrap leading-[1.45]"
                title={t('resetFilters')}
              >
                <RotateCcw className="h-3 w-3 shrink-0" />
                <span>{t('clearFilters')}</span>
              </button>
            )}
          </div>

          {/* Right Scroll Arrow Button (matching mobile UI) */}
          <button
            type="button"
            onClick={() => {
              if (pillsRef.current) {
                pillsRef.current.scrollBy({ left: 160, behavior: 'smooth' });
              }
            }}
            className="shrink-0 flex items-center justify-center h-8 w-8 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs transition-all active:scale-95 cursor-pointer"
            aria-label="Scroll categories right"
            title="Scroll categories"
          >
            <ChevronRight className="h-4 w-4 stroke-[2.2]" />
          </button>
        </div>
      </div>

      {/* Category Grid Modal with ZERO Clipping, Full Word Wrapping, and Clean Scrolling Viewport */}
      {isModalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3.5 sm:p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col border border-slate-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200 bg-slate-50/90 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shadow-2xs">
                  <Grid className="h-5 w-5" />
                </div>
                <div>
                  <div className='flex items-center gap-2'>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-[1.45]">
                      {lang === 'gu' ? 'કેટેગરી પસંદ કરો' : 'Select Category'}
                    </h3>
                    <span className="inline-flex items-center py-1 px-3 gap-1.5 rounded-xl bg-blue-50 border border-blue-200/80 text-xs font-bold text-blue-800 tracking-wide shadow-2xs leading-[1.45]">
                      {pillItems.length + 1} {t('categories')}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'gu' ? 'કોઈપણ કેટેગરી પર ક્લિક કરો' : 'Pick any category to filter items'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Category Grid (Compact 2-Column Layout, fits without scrolling) */}
            <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 flex-1 min-h-0">
              {/* All Products Option */}
              <button
                type="button"
                disabled={pendingCategory !== null}
                onClick={() => handleCategorySelect('')}
                className={`flex items-center justify-between p-3 sm:p-3.5 min-h-[46px] rounded-xl border text-left text-xs sm:text-sm font-semibold transition-all cursor-pointer leading-[1.5] ${
                  (!currentSearch && currentCategory === '') || pendingCategory === ''
                    ? 'bg-blue-600 text-white border-blue-600 shadow-md font-bold ring-2 ring-blue-500/30'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
                  {pendingCategory === '' ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0 text-white" />
                  ) : (
                    <Grid className={`h-4 w-4 shrink-0 ${!currentSearch && currentCategory === '' ? 'text-white' : 'text-blue-600'}`} />
                  )}
                  <span className="break-words whitespace-normal leading-[1.5] py-0.5">{t('all')}</span>
                </div>
                {!currentSearch && currentCategory === '' && pendingCategory !== '' && (
                  <Check className="h-4 w-4 text-white shrink-0 ml-1.5" />
                )}
              </button>

              {/* Individual Categories & Pill Groups */}
              {pillItems.map((pill) => {
                const label = lang === 'gu' ? pill.labelGu : pill.labelEn;
                const isSelected = !currentSearch && currentCategory === pill.key;
                const isLoadingThis = pendingCategory === pill.key;

                return (
                  <button
                    key={pill.key}
                    type="button"
                    disabled={pendingCategory !== null}
                    onClick={() => handleCategorySelect(pill.key)}
                    className={`flex items-center justify-between p-3 sm:p-3.5 min-h-[46px] rounded-xl border text-left text-xs sm:text-sm font-semibold transition-all cursor-pointer leading-[1.5] ${
                      isSelected || isLoadingThis
                        ? 'bg-blue-600 text-white border-blue-600 shadow-md font-bold ring-2 ring-blue-500/30'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-blue-50 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
                      {isLoadingThis && (
                        <Loader2 className="h-4 w-4 animate-spin shrink-0 text-white" />
                      )}
                      <span className="break-words whitespace-normal leading-[1.5] py-0.5">{label}</span>
                    </div>
                    {isSelected && !isLoadingThis && (
                      <Check className="h-4 w-4 text-white shrink-0 ml-1.5" />
                    )}
                  </button>
                );
              })}
            </div>


          </div>
        </div>,
        document.body
      )}

      {/* Owner Master Filter Modal */}
      {mounted && isMasterFilterOpen && onMasterFiltersChange && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setIsMasterFilterOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col gap-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {lang === 'gu' ? 'માસ્ટર ફિલ્ટર' : 'Master Filter'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMasterFilterOpen(false)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-4 pr-1">
              {/* 1. Product Status */}
              <div className="space-y-2">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'gu' ? 'પ્રોડક્ટ સ્થિતિ' : 'Status'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'ALL', label: lang === 'gu' ? 'બધા' : 'All' },
                    { value: 'ACTIVE', label: lang === 'gu' ? 'સક્રિય' : 'Active' },
                    { value: 'INACTIVE', label: lang === 'gu' ? 'નિષ્ક્રિય' : 'Deactive' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setDraftMaster((prev) => ({
                          ...prev,
                          status: opt.value as OwnerMasterFilters['status'],
                        }))
                      }
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        draftMaster.status === opt.value
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Missing Data / Audit Filters */}
              <div className="space-y-2">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'gu' ? 'ખૂટતી માહિતી ફિલ્ટર' : 'Missing Details'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { key: 'missingImage', label: lang === 'gu' ? 'ફોટો નથી (No Image)' : 'No Image' },
                    { key: 'missingVariants', label: lang === 'gu' ? 'વેરિઅન્ટ નથી (No Variants)' : 'No Variants' },
                    { key: 'missingGujaratiName', label: lang === 'gu' ? 'ગુજરાતી નામ નથી' : 'No Gujarati Name' },
                    { key: 'missingPrice', label: lang === 'gu' ? 'ભાવ નથી (No Price)' : 'No Price' },
                  ].map((item) => {
                    const active = draftMaster[item.key as keyof OwnerMasterFilters] as boolean;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setDraftMaster((prev) => ({
                            ...prev,
                            [item.key]: !active,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Wholesale Price Range Filter */}
              <div className="space-y-2">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'gu' ? 'ભાવ રેન્જ (₹)' : 'Price Range (₹)'}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={0}
                    value={draftMaster.minPrice}
                    onChange={(e) => setDraftMaster((prev) => ({ ...prev, minPrice: e.target.value }))}
                    placeholder={lang === 'gu' ? 'ઓછામાં ઓછો ₹' : 'Min ₹'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="number"
                    min={0}
                    value={draftMaster.maxPrice}
                    onChange={(e) => setDraftMaster((prev) => ({ ...prev, maxPrice: e.target.value }))}
                    placeholder={lang === 'gu' ? 'વધુમાં વધુ ₹' : 'Max ₹'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Under ₹100', min: '', max: '100' },
                    { label: '₹100 – ₹500', min: '100', max: '500' },
                    { label: '₹500+', min: '500', max: '' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setDraftMaster((prev) => ({
                          ...prev,
                          minPrice: preset.min,
                          maxPrice: preset.max,
                        }))
                      }
                      className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Sort by Name / Price / Newest */}
              <div className="space-y-2">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'gu' ? 'નામ / ભાવ પ્રમાણે ગોઠવો' : 'Sort By (Name / Price)'}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { value: 'default', label: lang === 'gu' ? 'ડિફૉલ્ટ' : 'Default' },
                    { value: 'name-asc', label: lang === 'gu' ? 'નામ (A → Z)' : 'Name (A → Z)' },
                    { value: 'name-desc', label: lang === 'gu' ? 'નામ (Z → A)' : 'Name (Z → A)' },
                    { value: 'price-asc', label: lang === 'gu' ? 'ભાવ: ઓછો → વધુ' : 'Price: Low → High' },
                    { value: 'price-desc', label: lang === 'gu' ? 'ભાવ: વધુ → ઓછો' : 'Price: High → Low' },
                    { value: 'newest', label: lang === 'gu' ? 'નવી ઉમેરેલ' : 'Newest First' },
                  ].map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() =>
                        setDraftMaster((prev) => ({
                          ...prev,
                          sortBy: s.value as OwnerMasterFilters['sortBy'],
                        }))
                      }
                      className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        draftMaster.sortBy === s.value
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setDraftMaster(DEFAULT_OWNER_MASTER_FILTERS);
                  onMasterFiltersChange(DEFAULT_OWNER_MASTER_FILTERS);
                  setIsMasterFilterOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{lang === 'gu' ? 'રીસેટ' : 'Reset All'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onMasterFiltersChange(draftMaster);
                  setIsMasterFilterOpen(false);
                }}
                className="flex-1 sm:flex-none px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs sm:text-sm font-bold text-white shadow-sm cursor-pointer"
              >
                {lang === 'gu' ? 'ફિલ્ટર લાગુ કરો' : 'Apply Filters'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
