'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  Home,
  Grid,
  Search,
  MapPin,
  ArrowUp,
  X,
  Check,
  Loader2
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatWhatsAppHref } from '@/lib/shopSettings';
import { getCategoryName } from '@/lib/catalogTranslations';

interface MobileBottomNavProps {
  categories?: string[];
  categoryGuMap?: Record<string, string>;
  activeCategory?: string;
  onSelectCategory?: (category: string) => void;
  isLoggedIn?: boolean;
}

export default function MobileBottomNav({
  categories = [],
  categoryGuMap,
  activeCategory = '',
  onSelectCategory,
}: MobileBottomNavProps) {
  const { lang, t } = useLanguage();
  const shop = useShopSettings();
  const router = useRouter();
  const pathname = usePathname();
  const isHomePage = pathname === '/';

  const [activeTab, setActiveTab] = useState<'home' | 'category' | 'search' | 'location' | 'whatsapp'>('home');
  const [isCategorySheetOpen, setIsCategorySheetOpen] = useState(false);
  const [pendingCategory, setPendingCategory] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  // Track scroll position to dynamically show Scroll To Top in the bottom bar
  useEffect(() => {
    const handleScroll = () => {
      const y = window.pageYOffset || document.documentElement.scrollTop || 0;
      setIsScrolled(y > 150);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // 1. Home / Scroll To Top (inside bottom bar itself)
  const handleHomeClick = () => {
    setActiveTab('home');
    setIsCategorySheetOpen(false);
    if (!isHomePage && !isScrolled) {
      router.push('/');
      return;
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // 2. Category - Open Category Bottom Sheet
  const handleCategoryClick = () => {
    setActiveTab('category');
    setIsCategorySheetOpen(true);
  };

  const handleCategorySelect = (cat: string) => {
    if (!isHomePage && cat === activeCategory && pendingCategory === null) {
      setIsCategorySheetOpen(false);
      return;
    }

    setPendingCategory(cat);

    if (isHomePage) {
      const url = cat ? `/products?category=${encodeURIComponent(cat)}` : '/products';
      router.push(url);
      return;
    }

    if (onSelectCategory) {
      onSelectCategory(cat);
    }

    // Scroll cleanly to sticky bar accounting for header height
    if (typeof window !== 'undefined') {
      const searchSection = document.getElementById('search-catalog-section');
      if (searchSection) {
        const rect = searchSection.getBoundingClientRect();
        const targetY = rect.top + (window.pageYOffset || document.documentElement.scrollTop) - 64;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      }
    }
  };

  // Keep category modal & spinner open until products/category actually finish updating
  useEffect(() => {
    if (pendingCategory === null) return;
    if (!isHomePage && activeCategory === pendingCategory) {
      const raf = requestAnimationFrame(() => {
        setIsCategorySheetOpen(false);
        setPendingCategory(null);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeCategory, pendingCategory, isHomePage]);

  // Safety timeout in case navigation is interrupted
  useEffect(() => {
    if (pendingCategory === null) return;
    const timer = setTimeout(() => {
      setPendingCategory(null);
      setIsCategorySheetOpen(false);
    }, 10000);
    return () => clearTimeout(timer);
  }, [pendingCategory]);

  // 3. Search - Scroll smoothly and focus product search input
  const handleSearchClick = () => {
    setActiveTab('search');
    setIsCategorySheetOpen(false);
    if (isHomePage) {
      router.push('/products?search=focus');
      return;
    }
    if (typeof window !== 'undefined') {
      const searchSection = document.getElementById('search-catalog-section');
      if (searchSection) {
        const rect = searchSection.getBoundingClientRect();
        const targetY = rect.top + (window.pageYOffset || document.documentElement.scrollTop) - 64;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      }

      setTimeout(() => {
        const searchInput = (document.getElementById('mobile-search-input') || document.querySelector('input[name="search"]')) as HTMLInputElement | null;
        if (searchInput) {
          searchInput.focus();
          searchInput.classList.add('ring-4', 'ring-blue-500/30');
          setTimeout(() => {
            searchInput.classList.remove('ring-4', 'ring-blue-500/30');
          }, 1500);
        }
      }, 200);
    }
  };

  // 4. Location - Open Google Maps
  const handleLocationClick = () => {
    setActiveTab('location');
    const url = shop.mapLink?.trim();
    if (url && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // 5. WhatsApp - Open WhatsApp Chat
  const handleWhatsAppClick = () => {
    setActiveTab('whatsapp');
    const url = formatWhatsAppHref(shop.whatsapp || shop.phone);
    if (url && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <>
      {/* =========================================================================
          FIXED BOTTOM NAVIGATION BAR (Mobile Only: md:hidden)
          - Exactly 5 items: Home/Top, Category, Search, Location, WhatsApp
          - Dark navy background (#0B132B)
          - Equal width per item (grid-cols-5)
          - Scroll To Top directly inside bottom bar Item 1 when scrolled
          - Authentic green WhatsApp circular badge
          - Rounded top corners + Safe area padding
         ========================================================================= */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-white/95 backdrop-blur-md rounded-t-2xl shadow-[0_-4px_20px_rgba(0,0,0,0.08)] border-t border-slate-200/90 font-sans pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        role="navigation"
        aria-label="Mobile Bottom Navigation"
      >
        <div className="grid grid-cols-5 items-center px-1.5 py-1.5 gap-1">
          {/* 1. Home / Scroll To Top (Integrated inside bottom bar) */}
          <button
            type="button"
            onClick={handleHomeClick}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${(isHomePage && activeTab === 'home' && !isCategorySheetOpen) || (!isHomePage && isScrolled)
              ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            title={!isHomePage && isScrolled ? (lang === 'gu' ? 'ઉપર જાઓ' : 'Scroll to top') : t('homeNav')}
          >
            {!isHomePage && isScrolled ? (
              <ArrowUp className="h-5 w-5 mb-0.5 stroke-[2.5] text-blue-600" />
            ) : (
              <Home className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            )}
            <span className="text-[10.5px] leading-[1.45] py-0.5 font-semibold tracking-tight">
              {!isHomePage && isScrolled ? (lang === 'gu' ? 'ઉપર' : 'Top') : t('homeNav')}
            </span>
          </button>

          {/* 2. Category - Opens Category Bottom Sheet */}
          <button
            type="button"
            onClick={handleCategoryClick}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${activeTab === 'category' || isCategorySheetOpen
              ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
          >
            <Grid className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            <span className="text-[10.5px] leading-[1.45] py-0.5 font-semibold tracking-tight">
              {t('categoryNav')}
            </span>
          </button>

          {/* 3. Search */}
          <button
            type="button"
            onClick={handleSearchClick}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${activeTab === 'search' && !isCategorySheetOpen
              ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
          >
            <Search className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            <span className="text-[10.5px] leading-[1.45] py-0.5 font-semibold tracking-tight">
              {t('searchNav')}
            </span>
          </button>

          {/* 4. Location */}
          <button
            type="button"
            onClick={handleLocationClick}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer ${activeTab === 'location'
              ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
          >
            <MapPin className="h-5 w-5 mb-0.5 stroke-[2.2]" />
            <span className="text-[10.5px] leading-[1.45] py-0.5 font-semibold tracking-tight">
              {t('locationNav')}
            </span>
          </button>

          {/* 5. WhatsApp (Official Authentic Green Badge) */}
          <button
            type="button"
            onClick={handleWhatsAppClick}
            className="flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-all cursor-pointer hover:bg-emerald-50/70 active:scale-95 group"
            title="Chat on WhatsApp"
          >
            <div className="h-5 w-5 rounded-full bg-[#25D366] flex items-center justify-center text-white shadow-xs mb-0.5 group-hover:scale-105 transition-transform">
              <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.301-.15-1.782-.88-2.058-.98-.277-.1-.478-.15-.679.15-.201.3-.778.98-.954 1.18-.176.201-.352.226-.653.075-.301-.15-1.272-.469-2.423-1.496-.895-.798-1.5-1.785-1.676-2.086-.176-.301-.019-.464.132-.614.136-.135.301-.351.452-.527.15-.176.201-.301.301-.502.1-.201.05-.376-.025-.527-.075-.15-.678-1.633-.929-2.235-.245-.586-.494-.507-.678-.516l-.578-.01c-.201 0-.527.075-.803.376s-1.054 1.03-1.054 2.512 1.08 2.914 1.23 3.115c.15.201 2.125 3.245 5.15 4.552.719.31 1.28.496 1.718.635.722.23 1.379.197 1.899.12.579-.086 1.782-.728 2.033-1.431.251-.703.251-1.306.176-1.431-.075-.126-.276-.201-.577-.351zm-5.441 7.218c-1.848 0-3.66-.497-5.242-1.437l-.376-.223-3.896 1.022 1.04-3.797-.245-.39c-1.032-1.642-1.577-3.545-1.577-5.495 0-5.672 4.615-10.287 10.289-10.287 2.748 0 5.332 1.07 7.275 3.013 1.944 1.944 3.014 4.528 3.014 7.277-.002 5.673-4.618 10.29-10.292 10.29zm8.74-19.03c-2.335-2.335-5.439-3.621-8.74-3.621-6.809 0-12.35 5.541-12.35 12.35 0 2.176.568 4.3 1.647 6.17l-1.75 6.39 6.538-1.715c1.808 1 3.86 1.528 5.915 1.529h.005c6.808 0 12.35-5.542 12.35-12.352 0-3.301-1.286-6.406-3.615-8.751z" />
              </svg>
            </div>
            <span className="text-[10.5px] leading-[1.45] py-0.5 font-bold tracking-tight text-emerald-600">
              {t('whatsappNav')}
            </span>
          </button>
        </div>
      </nav>

      {/* =========================================================================
          CENTERED CATEGORY MODAL (Triggered by Bottom Nav Category Tab)
         ========================================================================= */}
      {isCategorySheetOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex items-center justify-center p-3.5 sm:p-4">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => {
              if (pendingCategory === null) setIsCategorySheetOpen(false);
            }}
          />

          {/* Centered Category Modal */}
          <div className="relative bg-white rounded-3xl shadow-2xl p-3.5 sm:p-4 w-full max-w-lg max-h-[82dvh] flex flex-col z-10 border border-slate-200 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="w-full flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <Grid className="h-4.5 w-4.5 text-blue-600 shrink-0" />
                <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
                  {lang === 'gu' ? 'બધી કેટેગરીઝ' : 'All Categories'}
                </h3>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                  {categories.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingCategory(null);
                  setIsCategorySheetOpen(false);
                }}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all cursor-pointer"
                aria-label="Close categories"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Categories 2-Column Grid (Compact & No Scrolling Needed) */}
            <div className="grid grid-cols-2 gap-2 py-1 overflow-y-auto">
              {/* All Products Option */}
              <button
                type="button"
                disabled={pendingCategory !== null}
                onClick={() => handleCategorySelect('')}
                className={`flex items-center justify-between px-3 py-2 sm:py-2.5 rounded-xl text-left transition-all cursor-pointer min-h-[42px] ${activeCategory === '' || pendingCategory === ''
                  ? 'bg-blue-600 text-white font-bold shadow-2xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-200/70'
                  }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
                  {pendingCategory === '' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-white" />
                  ) : (
                    <Grid className={`h-3.5 w-3.5 shrink-0 ${activeCategory === '' ? 'text-white' : 'text-blue-600'}`} />
                  )}
                  <span className="text-xs sm:text-sm font-bold leading-[1.5] py-0.5 break-words">{lang === 'gu' ? 'બધી પ્રોડક્ટ્સ' : 'All Products'}</span>
                </div>
                {activeCategory === '' && pendingCategory !== '' && <Check className="h-3.5 w-3.5 text-white shrink-0 ml-1" />}
              </button>

              {/* Individual Category Items */}
              {categories.map((cat) => {
                const isSelected = activeCategory === cat;
                const isLoadingThis = pendingCategory === cat;
                const translated = getCategoryName(cat, lang, categoryGuMap);
                return (
                  <button
                    key={cat}
                    type="button"
                    disabled={pendingCategory !== null}
                    onClick={() => handleCategorySelect(cat)}
                    className={`flex items-center justify-between px-3 py-2.5 sm:py-3 rounded-xl text-left transition-all cursor-pointer min-h-[46px] ${isSelected || isLoadingThis
                      ? 'bg-blue-600 text-white font-bold shadow-2xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold border border-slate-200/70'
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
                      {isLoadingThis && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-white" />
                      )}
                      <span className="text-xs sm:text-sm font-bold leading-[1.5] py-0.5 break-words whitespace-normal">{translated}</span>
                    </div>
                    {isSelected && !isLoadingThis && <Check className="h-3.5 w-3.5 text-white shrink-0 ml-auto" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
