'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShoppingBag,
  PhoneCall,
  LayoutDashboard,
  Globe,
  Receipt,
  FileText,
  Loader2,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { useCart } from '@/context/CartContext';
import { formatTelHref, getLocalizedShopField } from '@/lib/shopSettings';

interface HeaderClientProps {
  shopName: string;
  shopLogoUrl: string;
  isLoggedIn: boolean;
  isCustomerLoggedIn: boolean;
}

export default function HeaderClient({
  shopName,
  shopLogoUrl,
  isLoggedIn: initialIsLoggedIn,
  isCustomerLoggedIn,
}: HeaderClientProps) {
  const { lang, toggleLanguage, t } = useLanguage();
  const shop = useShopSettings();
  const { totalItems, setIsCartOpen } = useCart();
  const [isLoggedIn, setIsLoggedIn] = useState(initialIsLoggedIn);
  const [navigatingTarget, setNavigatingTarget] = useState<string | null>(null);
  const displayShopName = getLocalizedShopField(shop, lang) || shopName;
  const displayLogoUrl = shop.logoUrl || shopLogoUrl || '/logo.svg';
  const displayPhone = shop.phone?.trim() || '+91 98765 43210';
  const phoneHref = formatTelHref(displayPhone);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!shop.isDbConfigured) return;
    if (!document.cookie.includes('shop_owner_hint=1')) {
      return;
    }
    let cancelled = false;
    fetch('/api/owner/session-status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.authenticated === 'boolean') {
          setIsLoggedIn(data.authenticated);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <header className="bg-white border-b border-gray-100 sticky top-0 z-40 transition-all">
        {/* =========================================================================
            1. MOBILE HEADER (< md)
               - Only Brand Logo (No text name)
               - Call button
               - Language selector (ગુ / EN)
               - Login / Dashboard button
           ========================================================================= */}
        <div className="flex md:hidden items-center justify-between h-14 px-2.5 sm:px-3 w-full max-w-[1720px] mx-auto gap-1.5">
          {/* Left: Brand Logo only */}
          <Link
            href="/"
            className="flex items-center shrink-0"
            aria-label={displayShopName}
          >
            {displayLogoUrl && (
              <Image
                src={displayLogoUrl}
                alt={displayShopName}
                width={80}
                height={32}
                priority
                className="h-7 sm:h-8 w-auto max-w-[85px] sm:max-w-[105px] object-contain shrink-0"
              />
            )}
          </Link>

          {/* Right: Call + Language Toggle + Cart + Login / Dashboard Button (Squarish rounded-lg) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* 1. Direct Phone Call Button */}
            <a
              href={phoneHref}
              title={t('callTooltip')}
              className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 flex items-center justify-center transition-all active:scale-95 shrink-0 border border-slate-200/80"
              aria-label={t('callTooltip')}
            >
              <PhoneCall className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </a>

            {/* 2. Language Selector Button */}
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-8 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center gap-1 text-[11px] min-[390px]:text-xs font-bold leading-[1.45] text-slate-700 active:scale-95 transition-all shrink-0 cursor-pointer"
              title={lang === 'en' ? 'ગુજરાતીમાં જુઓ' : 'View in English'}
            >
              <Globe className="hidden min-[440px]:inline h-3.5 w-3.5 text-slate-500 shrink-0" />
              <span>{lang === 'en' ? 'ગુજ' : 'EN'}</span>
            </button>

            {/* 2.5 Live Cart Badge Button (Mobile) */}
            {totalItems > 0 && (
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="min-h-8 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1 text-[11px] min-[390px]:text-xs font-black active:scale-95 transition-all shrink-0 shadow-sm cursor-pointer animate-in zoom-in-95 duration-150"
                title={lang === 'gu' ? 'અંદાજિત ઓર્ડર યાદી' : 'Order Estimate List'}
              >
                <Receipt className="h-3.5 w-3.5 shrink-0" />
                <span className="leading-[1.3]">{totalItems}</span>
              </button>
            )}


            {/* 3. Login / Dashboard Button */}
            {isLoggedIn && (<Link
                href="/owner"
                onClick={(e) => {
                  if (navigatingTarget) { e.preventDefault(); return; }
                  setNavigatingTarget('/owner');
                }}
                className={`min-h-8 px-2 sm:px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white flex items-center gap-1 text-[11px] min-[390px]:text-xs font-bold active:scale-95 transition-all shrink-0 shadow-2xs ${navigatingTarget === '/owner' ? 'opacity-75 pointer-events-none' : ''}`}
              >
                {navigatingTarget === '/owner' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />}
                <span className="leading-[1.45]">{lang === 'gu' ? 'ડેશબોર્ડ' : 'Dashboard'}</span>
              </Link>)}
            {isCustomerLoggedIn && (
              <Link
                href="/my-bills"
                onClick={(e) => {
                  if (navigatingTarget) { e.preventDefault(); return; }
                  setNavigatingTarget('/my-bills');
                }}
                className={`min-h-8 px-2 sm:px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white flex items-center gap-1 text-[11px] min-[390px]:text-xs font-bold active:scale-95 transition-all shrink-0 shadow-2xs md:min-h-0 md:gap-2 md:px-4 md:py-2.5 md:text-sm ${navigatingTarget === '/my-bills' ? 'opacity-75 pointer-events-none' : ''}`}
                title={lang === 'gu' ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95 \u0aac\u0abf\u0ab2' : 'Customer Bills'}
              >
                {navigatingTarget === '/my-bills' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin md:h-4 md:w-4" /> : <FileText className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" />}
                <span>{lang === 'gu' ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95 \u0aac\u0abf\u0ab2' : 'Customer Bills'}</span>
              </Link>
            )}
            {!isLoggedIn && !isCustomerLoggedIn && (<Link
                href="/login"
                onClick={(e) => {
                  if (navigatingTarget) { e.preventDefault(); return; }
                  setNavigatingTarget('/login');
                }}
                className={`min-h-8 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1 text-[11px] min-[390px]:text-xs font-bold active:scale-95 transition-all shrink-0 shadow-2xs ${navigatingTarget === '/login' ? 'opacity-75 pointer-events-none' : ''}`}
              >
                {navigatingTarget === '/login' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <ShoppingBag className="h-3.5 w-3.5 shrink-0" />}
                <span className="leading-[1.45]">{lang === 'gu' ? 'લૉગિન' : 'Login'}</span>
              </Link>)}
          </div>
        </div>

        {/* =========================================================================
            2. DESKTOP HEADER (md+) - Logo + Shop Name together
           ========================================================================= */}
        <div className="hidden md:flex items-center justify-between h-16 w-full max-w-[1720px] mx-auto px-6 md:px-8 lg:px-11 xl:px-12 2xl:px-14">
          <div className="flex items-center space-x-3">
            {displayLogoUrl && (
              <Link href="/" className="group shrink-0 flex items-center" aria-label={displayShopName}>
                <Image
                  src={displayLogoUrl}
                  alt={displayShopName}
                  width={90}
                  height={36}
                  priority
                  className="h-9 sm:h-10 w-auto object-contain transition-transform group-hover:scale-105"
                />
              </Link>
            )}
            <div className="flex flex-col">
              <Link href="/" className="group">
                <span className="text-xl font-bold tracking-tight text-slate-900 group-hover:text-blue-700 transition-colors">
                  {displayShopName}
                </span>
              </Link>
            </div>
          </div>

          <nav className="flex items-center space-x-6">
            <a href={phoneHref} title={t('callTooltip')} className="text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors flex items-center gap-1.5">
              <PhoneCall className="h-4 w-4" /> {displayPhone}
            </a>

            {/* Language Toggle */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-all active:scale-95 cursor-pointer"
              title={lang === 'en' ? 'ગુજરાતીમાં જુઓ' : 'View in English'}
            >
              <Globe className="h-4 w-4" />
              <span>{t('language')}</span>
            </button>

            {/* Live Order Bill Button (Desktop) */}
            {totalItems > 0 && (
              <button
                type="button"
                onClick={() => {
                  const billEl = document.querySelector('aside');
                  if (billEl && window.innerWidth >= 1024 && billEl.offsetParent !== null) {
                    const catalogSection = document.getElementById('search-catalog-section');
                    if (catalogSection) {
                      const rect = catalogSection.getBoundingClientRect();
                      const targetY =
                        rect.top + (window.pageYOffset || document.documentElement.scrollTop) - 64;
                      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
                    }
                    const panelCard = billEl.firstElementChild as HTMLElement | null;
                    if (panelCard) {
                      panelCard.classList.add('ring-4', 'ring-emerald-400/70');
                      setTimeout(() => {
                        panelCard.classList.remove('ring-4', 'ring-emerald-400/70');
                      }, 1100);
                    }
                  } else {
                    setIsCartOpen(true);
                  }
                }}
                className="flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-sm font-extrabold text-white transition-all shadow-md active:scale-95 cursor-pointer animate-in zoom-in-95"
              >
                <Receipt className="h-4 w-4" />
                <span>{lang === 'gu' ? `ઓર્ડર યાદી (${totalItems})` : `Estimate List (${totalItems})`}</span>
              </button>
            )}


            {isLoggedIn && (<Link
                href="/owner"
                onClick={(e) => {
                  if (navigatingTarget) { e.preventDefault(); return; }
                  setNavigatingTarget('/owner');
                }}
                className={`flex items-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 px-5 py-2.5 text-sm font-bold text-white transition-all shadow-md hover:shadow-lg active:scale-95 ${navigatingTarget === '/owner' ? 'opacity-75 pointer-events-none' : ''}`}
              >
                {navigatingTarget === '/owner' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LayoutDashboard className="h-4 w-4" />}
                <span>{t('dashboard')}</span>
              </Link>)}
            {isCustomerLoggedIn && (
              <Link
                href="/my-bills"
                onClick={(e) => {
                  if (navigatingTarget) { e.preventDefault(); return; }
                  setNavigatingTarget('/my-bills');
                }}
                className={`flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition-all shadow-md hover:shadow-lg active:scale-95 ${navigatingTarget === '/my-bills' ? 'opacity-75 pointer-events-none' : ''}`}
                title={lang === 'gu' ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95 \u0aac\u0abf\u0ab2' : 'Customer Bills'}
              >
                {navigatingTarget === '/my-bills' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                <span>{lang === 'gu' ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95 \u0aac\u0abf\u0ab2' : 'Customer Bills'}</span>
              </Link>
            )}
            {!isLoggedIn && !isCustomerLoggedIn && (<Link
                href="/login"
                onClick={(e) => {
                  if (navigatingTarget) { e.preventDefault(); return; }
                  setNavigatingTarget('/login');
                }}
                className={`flex items-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 px-5 py-2.5 text-sm font-bold text-white transition-all shadow-md hover:shadow-lg active:scale-95 ${navigatingTarget === '/login' ? 'opacity-75 pointer-events-none' : ''}`}
              >
                {navigatingTarget === '/login' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />}
                <span>{navigatingTarget === '/login' ? (lang === 'gu' ? 'ખુલી રહ્યું છે...' : 'Opening...') : (lang === 'gu' ? '\u0ab2\u0ac9\u0a97\u0abf\u0aa8' : 'Login')}</span>
              </Link>)}
          </nav>
        </div>
      </header>
    </>
  );
}
